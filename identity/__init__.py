import base64
import bcrypt
import datetime
import decimal
import html
import io
import os
import json
import logging
import smtplib
import time
import requests
import urllib
import zoneinfo

from email.message import EmailMessage
from functools import wraps
from .crypto import SettingsUtil, CryptoUtil
from .models import member

from authlib.integrations.flask_client import OAuth
from authlib.integrations.base_client.errors import OAuthError

try:
    import identity.config as config
except Exception:
    print('ERROR', 'Missing "config.py" file. See https://github.com/synshop/ShopIdentifyer/ for info')
    quit()

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

# Think about moving to pymysql
import MySQLdb as mysql
import MySQLdb.cursors

from fpdf import FPDF
from fpdf.fonts import FontFace

from flask import Flask, request, g, redirect, make_response, jsonify, session, url_for, send_from_directory
from flask.json.provider import DefaultJSONProvider

ENCRYPTION_KEY = SettingsUtil.EncryptionKey.get()

app = Flask(__name__)

try:
    app.secret_key = CryptoUtil.decrypt(config.ENCRYPTED_SESSION_KEY, ENCRYPTION_KEY)
except Exception as e:
    print('ERROR', 'Failed to decrypt "ENCRYPTED_" config variables in "config.py".  Error was:', e)
    quit()

# Encrypted Configuration
app.config['STRIPE_TOKEN'] = CryptoUtil.decrypt(config.ENCRYPTED_STRIPE_TOKEN, ENCRYPTION_KEY)
app.config['DATABASE_PASSWORD'] = CryptoUtil.decrypt(config.ENCRYPTED_DATABASE_PASSWORD, ENCRYPTION_KEY)
app.config['STRIPE_CACHE_REBUILD_CRON'] = config.STRIPE_CACHE_REBUILD_CRON
app.config['MEMBERS_TABLE_REFRESH_CRON'] = config.MEMBERS_TABLE_REFRESH_CRON
app.config['STRIPE_CACHE_DEACTIVATE_CRON'] = config.STRIPE_CACHE_DEACTIVATE_CRON
app.config['SMTP_USERNAME'] = CryptoUtil.decrypt(config.ENCRYPTED_SMTP_USERNAME, ENCRYPTION_KEY)
app.config['SMTP_PASSWORD'] = CryptoUtil.decrypt(config.ENCRYPTED_SMTP_PASSWORD, ENCRYPTION_KEY)
app.config['DISCORD_BOT_TOKEN'] = CryptoUtil.decrypt(config.ENCRYPTED_DISCORD_BOT_TOKEN, ENCRYPTION_KEY)
app.config['AUTH0_CLIENT_SECRET'] = CryptoUtil.decrypt(config.ENCRYPTED_AUTH0_CLIENT_SECRET, ENCRYPTION_KEY)

# Plaintext Configuration
app.config['STRIPE_VERSION'] = config.STRIPE_VERSION
app.config['SMTP_SERVER'] = config.SMTP_SERVER
app.config['SMTP_PORT'] = config.SMTP_PORT

app.config["DISCORD_MANAGE_ROLES"] = config.DISCORD_MANAGE_ROLES
app.config['DISCORD_GUILD_ID'] = config.DISCORD_GUILD_ID
app.config['DISCORD_ROLE_PAID_MEMBER'] = config.DISCORD_ROLE_PAID_MEMBER
app.config['DISCORD_ROLE_VETTED_MEMBER'] = config.DISCORD_ROLE_VETTED_MEMBER

app.config['LOG_FILE'] = config.LOG_FILE
app.config['PERMANENT_SESSION_LIFETIME'] = datetime.timedelta(hours=12)

# Caps uploads (the vetting document PDF); larger requests get a 413
app.config['MAX_CONTENT_LENGTH'] = 10 * 1024 * 1024

app.config['AUTH0_CLIENT_ID'] = config.AUTH0_CLIENT_ID
app.config['AUTH0_DOMAIN'] = config.AUTH0_DOMAIN

# Logging
file_handler = logging.FileHandler(app.config['LOG_FILE'])
file_handler.setFormatter(logging.Formatter('%(asctime)s: %(message)s'))
file_handler.setLevel(logging.INFO)
app.logger.setLevel(logging.INFO)
app.logger.addHandler(file_handler)

app.logger.info("------------------------------")
app.logger.info("SYN Shop Id Started...")
app.logger.info("------------------------------")

# Imports down here so that they can see the app.config elements
import identity.stripe

oauth = OAuth(app)

oauth.register(
    "auth0",
    client_id=app.config['AUTH0_CLIENT_ID'],
    client_secret=app.config['AUTH0_CLIENT_SECRET'],
    client_kwargs={
        "scope": "openid profile email",
    },
    server_metadata_url=f'https://{app.config["AUTH0_DOMAIN"]}/.well-known/openid-configuration',
)

def connect_db():
    return mysql.connect(
        host=config.DATABASE_HOST,
        user=config.DATABASE_USER,
        passwd=app.config["DATABASE_PASSWORD"],
        db=config.DATABASE_SCHEMA
    )


def get_db():
    if not hasattr(g, 'mysql_db'):
        g.mysql_db = connect_db()
    return g.mysql_db


@app.teardown_appcontext
def close_db(error):
    if hasattr(g, 'mysql_db'):
        g.mysql_db.close()


# Start cron tasks
s1 = BackgroundScheduler()

# This helps with stripe information lookup performance
@s1.scheduled_job(CronTrigger.from_crontab(app.config['STRIPE_CACHE_REBUILD_CRON']))
def rebuild_stripe_cache():
    app.logger.info("rebuilding stripe cache")

    member_array = identity.stripe.get_stripe_customers()

    with app.app_context():
        db = get_db()

        # Build into a staging table and swap it in, so stripe_cache is never empty or partial
        cur = db.cursor()
        cur.execute("drop table if exists stripe_cache_new")
        cur.execute("create table stripe_cache_new like stripe_cache")

        for member in member_array:

            row = {
                'stripe_id': member['stripe_id'],
                'created_on': member['stripe_created_on'],
                'email': member['stripe_email'],
                'full_name': member['stripe_full_name'],
                'discord_username': member['stripe_discord_username'],
                'last_payment_status': member['stripe_last_payment_status'],
                'subscription_id': member['stripe_subscription_id'],
                'subscription_description': member['stripe_subscription_description'],
                'subscription_status': member['stripe_subscription_status'],
                'subscription_created_on': member['stripe_subscription_created_on'],
                'coupon': member['stripe_coupon_description'],
                'coupon_percent_off': member['stripe_coupon_percent_off'],
            }
            row.update({f: member[f] for f in identity.stripe.WAIVER_FIELDS})

            cur = db.cursor()
            cur.execute("insert into stripe_cache_new (%s) values (%s)" % (
                ', '.join(row), ', '.join(['%s'] * len(row))), tuple(row.values()))

        db.commit()

        # RENAME TABLE swaps both names atomically
        cur.execute("drop table if exists stripe_cache_old")
        cur.execute("rename table stripe_cache to stripe_cache_old, stripe_cache_new to stripe_cache")
        cur.execute("drop table stripe_cache_old")

    put_kv_item('stripe_cache_rebuild',datetime.datetime.now())
    app.logger.info("finished rebuilding stripe cache")


# Rebuild members table attributes from stripe_cache
@s1.scheduled_job(CronTrigger.from_crontab(app.config['MEMBERS_TABLE_REFRESH_CRON']))
def refresh_members_table():
    app.logger.info("updating members table")

    # Stamp with the last successful rebuild, not now, so a failing rebuild doesn't keep members "seen"
    last_rebuild = get_kv_item('stripe_cache_rebuild')
    if last_rebuild is None:
        app.logger.info("stripe_cache has never been rebuilt, skipping members table update")
        return

    with app.app_context():
        db = get_db()

        # Copy Stripe-sourced fields so they survive the member dropping out of stripe_cache.
        # changed_on is set to itself so the sync doesn't bump it; it tracks the last real edit
        cur = db.cursor()
        cur.execute("""
            UPDATE members m
            JOIN stripe_cache sc ON sc.stripe_id = m.stripe_id
            SET
                m.full_name = COALESCE(NULLIF(sc.full_name, ''), m.full_name),
                m.email = COALESCE(NULLIF(sc.email, ''), m.email),
                m.discord_username = COALESCE(NULLIF(sc.discord_username, ''), m.discord_username),
                m.last_seen_in_stripe = %s,
                m.changed_on = m.changed_on
        """, (last_rebuild,))
        copy_waiver_from_stripe_cache(cur)
        db.commit()

    app.logger.info("finished updating members table")



# Copy liability waiver details from stripe_cache to members, for one member or all of them.
# The fields describe one signature, so they're copied as a set, and only when Stripe has a
# signed waiver. A member who drops out of stripe_cache keeps their last waiver
def copy_waiver_from_stripe_cache(cur, stripe_id=None):
    waiver_set = ', '.join('m.%s = sc.%s' % (f, f) for f in identity.stripe.WAIVER_FIELDS)
    sql_stmt = """
        UPDATE members m
        JOIN stripe_cache sc ON sc.stripe_id = m.stripe_id
        SET %s, m.changed_on = m.changed_on
        WHERE NULLIF(sc.waiver_signed_at, '') IS NOT NULL
    """ % waiver_set

    if stripe_id is None:
        cur.execute(sql_stmt)
    else:
        cur.execute(sql_stmt + " AND m.stripe_id = %s", (stripe_id,))


# Nightly email report of members who no longer have a Stripe subscription
# but still have access. Offboarding itself is done manually at /admin/offboard
@s1.scheduled_job(CronTrigger.from_crontab(app.config['STRIPE_CACHE_DEACTIVATE_CRON']))
def report_members_to_offboard():
    with app.app_context():

        app.logger.info("[OFFBOARD REPORT] - Checking for members to offboard...")
        db = get_db()
        cur = db.cursor()
        cur.execute("select count(*) from stripe_cache")

        # An empty cache means the rebuild failed, and every member would look cancelled
        if cur.fetchone()[0] == 0:
            app.logger.info("[OFFBOARD REPORT] - stripe_cache is empty, skipping report.")
            return

        members = get_members_to_offboard()
        bad_standing = get_members_in_bad_standing()

        if len(members) != 0 or len(bad_standing) != 0:
            send_offboarding_report_email(members, bad_standing)
        else:
            app.logger.info("[OFFBOARD REPORT] - No members need offboarding or are in bad standing.")


if config.SCHEDULER_ENABLED == True:
    s1.start()


# End cron tasks

# Testing Only
def m_inspect_user(email=None):
    member_array = identity.stripe.m_inspect_user(email)


# Push a value in the k,v store
def put_kv_item(k=None,v=None):
    with app.app_context():

        try:
            db = get_db()
            cur = db.cursor()

            s = "INSERT INTO kv_store (k,v) VALUES(%s,%s) ON DUPLICATE KEY UPDATE k=%s, v=%s"
            cur.execute(s, (k,v,k,v))
            db.commit()
            return True
        except Exception as e:
            print(e)
            return False


# Get a value from the k,v store
def get_kv_item(k=None):
    with app.app_context():

        try:
            db = get_db()
            cur = db.cursor()

            stmt = "select v from kv_store where k = %s"
            cur.execute(stmt, (k,))
            entry = cur.fetchone()
            return entry[0]
        except:
            return None

# Determine if user is allowed to log in
def is_admin(email=None):
    with app.app_context():

        try:
            db = get_db()
            cur = db.cursor()

            stmt = "select email from admins where email = %s"
            cur.execute(stmt, (email,))
            entries = cur.fetchall()
            if entries[0][0] == email:
                return True
            else:
                return False
        except Exception as e:
            app.logger.info(e)
            return False
   

# --- HTML email helpers
#
# Alert emails are one column of cards with inline styles, the only styling email
# clients reliably keep, so they read on a phone without zooming or scrolling sideways.
# Links into ShopIdentifyer only help on a desktop, since it isn't reachable from
# phones, so they carry the desktop-only class, which a media query in the page head
# hides on narrow screens. A client that drops the <style> block shows them everywhere,
# which is harmless. With no SITE_URL in the config there are no links at all.

EMAIL_FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
EMAIL_MUTED = "#5f6b7a"
EMAIL_LINK = "#006ce0"


# "past_due" -> "Past due", "requires_payment_method" -> "Requires payment method"
def _humanize(value):
    return str(value).replace('_', ' ').capitalize() if value else 'None'


# The full ShopIdentifyer URL for a path such as /member/cus_123, or None when the
# config has no SITE_URL
def _site_url(path):
    base = (getattr(config, 'SITE_URL', '') or '').rstrip('/')
    return base + path if base else None


def _email_row(label, value):
    return ('<tr><td style="padding:2px 12px 2px 0;color:%s;white-space:nowrap;vertical-align:top">%s</td>'
            '<td style="padding:2px 0;word-break:break-word">%s</td></tr>' % (EMAIL_MUTED, label, value))


# A small "Open in ShopIdentifyer" link under a card, shown on desktops only
def _email_card_link(url, label="Open in ShopIdentifyer"):
    if not url:
        return ''
    return ('<div class="desktop-only" style="margin:8px 0 0;font-size:14px">'
            '<a href="%s" style="color:%s">%s &rsaquo;</a></div>' % (html.escape(url), EMAIL_LINK, label))


# A button, shown on desktops only
def _email_button(url, label):
    if not url:
        return ''
    return ('<div class="desktop-only" style="margin:16px 0 0">'
            '<a href="%s" style="display:inline-block;background:%s;color:#ffffff;text-decoration:none;'
            'font-weight:600;font-size:15px;padding:10px 18px;border-radius:20px">%s</a></div>'
            % (html.escape(url), EMAIL_LINK, label))


def _email_card(title, rows, accent, link=''):
    return ('<div style="border:1px solid #d1d5db;border-left:4px solid %s;border-radius:8px;padding:12px 14px;'
            'margin:0 0 12px">'
            '<div style="font-size:17px;font-weight:600;margin:0 0 6px">%s</div>'
            '<table role="presentation" style="border-collapse:collapse;font-size:15px;line-height:1.4">%s</table>'
            '%s</div>' % (accent, html.escape(title or ''), ''.join(rows), link))


def _email_page(heading, body, footer=None):
    return (
        '<!DOCTYPE html><html><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<style>@media only screen and (max-width:600px){'
        '.desktop-only{display:none !important;max-height:0;overflow:hidden}}</style></head>'
        '<body style="margin:0;padding:0;background:#f4f4f4">'
        '<div style="max-width:600px;margin:0 auto;padding:16px;background:#ffffff;color:#0f141a;%s">'
        '<h1 style="font-size:22px;margin:4px 0 12px">%s</h1>%s%s'
        '</div></body></html>' % (EMAIL_FONT, heading, body,
                                  '<p style="margin:28px 0 0;color:%s;font-size:13px">%s</p>' % (EMAIL_MUTED, footer)
                                  if footer else ''))


def _send_email(subject, text, html_body):
    msg = EmailMessage()
    msg["to"] = config.SMTP_ALERT_TO
    msg["from"] = config.SMTP_ALERT_FROM
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html_body, subtype='html')
    with smtplib.SMTP_SSL(config.SMTP_SERVER, config.SMTP_PORT) as smtp:
        smtp.login(app.config['SMTP_USERNAME'], app.config['SMTP_PASSWORD'])
        smtp.send_message(msg)


def _member_path(stripe_id):
    return '/member/' + urllib.parse.quote(stripe_id or '', safe='')


def _token_path(rfid_token_hex):
    return '/admin/dooraccess/tokenattributes/edit?rfid_token_hex=' + urllib.parse.quote(rfid_token_hex or '', safe='')


def _swipe_time():
    return datetime.datetime.now(SHOP_TIMEZONE).strftime('%a %b %-d, %-I:%M %p')


# Send a nightly report of members who need offboarding
#
# Builds the report as (subject, plain text, HTML)
def build_offboarding_report(members, bad_standing=()):
    esc = html.escape

    subject = "[OFFBOARDING] - %s member(s) need offboarding, %s in bad standing" % (
        len(members), len(bad_standing))

    # --- Plain text, for mail clients that don't show HTML
    text = ["%d NEED OFFBOARDING" % len(members),
            "No Stripe subscription, but they still have access.",
            "Remove their cards from the door controller and take anyone with a VCarve Pro",
            "license off the VCarve Pro member list, then offboard them in ShopIdentifyer:",
            "Members > Offboard.", ""]
    for m in members:
        tokens = ", ".join(t['rfid_token_hex'] for t in m['rfid_tokens']) or "none"
        text += ["- %s" % m['full_name'],
                 "  Status: %s, %s" % (m['member_status'], m['is_vetted']),
                 "  RFID tokens: %s" % tokens,
                 "  Discord: %s" % (m['discord_username'] or "none"),
                 "  VCarve Pro: %s" % ("yes, remove from the member list" if m.get('has_vcarve') else "no"), ""]
    if not members:
        text += ["None", ""]
    text += ["", "%d IN BAD STANDING (heads up, no action needed yet)" % len(bad_standing),
             "Past due or unpaid. Stripe cancels the subscription if payment keeps failing,",
             "and they'll then need offboarding.", ""]
    for m in bad_standing:
        text += ["- %s" % m['full_name'],
                 "  %s: %s" % (m['subscription_description'], _humanize(m['subscription_status'])),
                 "  Last payment: %s" % _humanize(m['last_payment_status']),
                 "  Email: %s" % (m['email'] or "none"),
                 "  Door access: %s" % ("yes" if m['has_rfid'] else "no"), ""]
    if not bad_standing:
        text += ["None", ""]

    # --- HTML
    def section(heading, count, intro, cards, empty):
        return ('<h2 style="font-size:19px;margin:28px 0 4px">%s <span style="color:%s;font-weight:400">(%d)</span></h2>'
                '<p style="margin:0 0 14px;color:%s;font-size:15px">%s</p>%s'
                % (heading, EMAIL_MUTED, count, EMAIL_MUTED, intro,
                   ''.join(cards) or '<p style="font-size:15px">%s</p>' % empty))

    offboard_cards = [_email_card(m['full_name'] or m['stripe_id'], [
        _email_row('Status', '%s, %s' % (esc(m['member_status']), esc(m['is_vetted']))),
        _email_row('RFID tokens', esc(", ".join(t['rfid_token_hex'] for t in m['rfid_tokens']) or "None")),
        _email_row('Discord', esc(m['discord_username'] or "None")),
        _email_row('VCarve Pro', '<strong>Yes</strong>, remove from the member list' if m.get('has_vcarve') else 'No'),
    ], '#d63f38', _email_card_link(_site_url(_member_path(m['stripe_id'])))) for m in members]

    bad_cards = [_email_card(m['full_name'] or m['stripe_id'], [
        _email_row('Plan', esc(m['subscription_description'] or "None")),
        _email_row('Status', esc(_humanize(m['subscription_status']))),
        _email_row('Last payment', esc(_humanize(m['last_payment_status']))),
        _email_row('Email', '<a href="mailto:%s" style="color:%s">%s</a>' % (esc(m['email']), EMAIL_LINK, esc(m['email']))
                   if m['email'] else 'None'),
        _email_row('Door access', 'Yes' if m['has_rfid'] else 'No'),
    ], '#c33d00' if m['subscription_status'] == 'unpaid' else '#f2a600',
        _email_card_link(_site_url(_member_path(m['stripe_id'])))) for m in bad_standing]

    body = (
        '<div style="font-size:16px;line-height:1.5">'
        '<strong>%d</strong> to offboard &middot; <strong>%d</strong> in bad standing</div>%s%s%s'
    ) % (len(members), len(bad_standing),
         _email_button(_site_url('/admin/offboard'), 'Open the Offboard page') if members else '',
         section('Need offboarding', len(members),
                 'No Stripe subscription, but they still have access. Remove their cards from the door controller '
                 'and take anyone with a VCarve Pro license off the VCarve Pro member list, then offboard them '
                 'in ShopIdentifyer: <strong>Members &rsaquo; Offboard</strong>.',
                 offboard_cards, 'Nobody needs offboarding.'),
         section('Bad standing', len(bad_standing),
                 'Heads up, no action needed yet. Past due or unpaid: Stripe cancels the subscription if payment '
                 'keeps failing, and they&rsquo;ll then need offboarding.',
                 bad_cards, 'Nobody is in bad standing.'))

    html_body = _email_page('Offboarding report', body,
                            'Sent nightly by ShopIdentifyer. Nobody is offboarded automatically.')
    return subject, "\n".join(text), html_body


def send_offboarding_report_email(members, bad_standing=()):
    bad_standing = [dict(m, has_rfid=member_has_authorized_rfid(m['stripe_id'])) for m in bad_standing]
    email_subject, email_text, email_html = build_offboarding_report(members, bad_standing)

    if config.SMTP_SEND_EMAIL:
        app.logger.info("Sending offboarding report email")
        _send_email(email_subject, email_text, email_html)
    else:
        app.logger.info("[OFFBOARD REPORT][EMAIL DISABLED] - %s member(s) need offboarding: %s; "
                        "%s in bad standing: %s" % (
            len(members), ", ".join(m['stripe_id'] for m in members),
            len(bad_standing), ", ".join(m['stripe_id'] for m in bad_standing)))


# --- Door swipe alerts

# Builds a swipe alert for a member as (subject, plain text, HTML). in_good_standing
# picks between the plain swipe notice and the Stripe issue warning.
def build_door_access_alert(member, stripe_info, in_good_standing, swiped_at):
    esc = html.escape
    name = member['full_name']
    discord = member['discord_username'] or None
    plan = stripe_info['stripe_subscription_description']
    status = _humanize(stripe_info['stripe_subscription_status'])
    payment = _humanize(stripe_info['stripe_last_payment_status'])

    if in_good_standing:
        subject = "[DOOR ACCESS ALERT] - %s (%s) swiped in" % (name, member['discord_username'])
        heading, accent = 'Member swiped in', '#00802f'
        intro = '%s swiped in at %s.' % (name, swiped_at)
    else:
        subject = "[DOOR ACCESS ALERT] - %s swiped in but has a Stripe issue" % (name,)
        heading, accent = 'Swipe with a Stripe issue', '#c33d00'
        intro = ('%s swiped in at %s, but their Stripe subscription isn\'t in good standing. '
                 'Check their payment.' % (name, swiped_at))

    text = [intro, "",
            "Name: %s" % name,
            "Discord: %s" % (discord or "none"),
            "Plan: %s" % plan,
            "Status: %s" % status,
            "Last payment: %s" % payment, ""]

    card = _email_card(name, [
        _email_row('Discord', esc(discord or 'None')),
        _email_row('Plan', esc(plan or 'None')),
        _email_row('Status', esc(status)),
        _email_row('Last payment', esc(payment)),
        _email_row('Swiped in', esc(swiped_at)),
    ], accent, _email_card_link(_site_url(_member_path(member['stripe_id']))))

    body = '<p style="margin:0 0 14px;font-size:16px;line-height:1.5">%s</p>%s' % (esc(intro), card)
    html_body = _email_page(heading, body)
    return subject, "\n".join(text), html_body


# Builds the alert for a token that isn't attached to a member as (subject, plain text, HTML)
def build_unassigned_token_alert(rfid_token_hex, swiped_at):
    esc = html.escape
    subject = "[UNASSIGNED RFID ALERT] - The token %s is being used to swipe in but is not attached to a member" % (
        rfid_token_hex,)
    intro = ('The RFID token %s was used to swipe in at %s, but it isn\'t attached to a member, '
             'so there\'s no Stripe information for it.' % (rfid_token_hex, swiped_at))
    text = [intro, ""]

    card = _email_card(rfid_token_hex, [
        _email_row('Member', 'None'),
        _email_row('Swiped in', esc(swiped_at)),
    ], '#c33d00', _email_card_link(_site_url(_token_path(rfid_token_hex)), 'Manage this token'))

    body = '<p style="margin:0 0 14px;font-size:16px;line-height:1.5">%s</p>%s' % (esc(intro), card)
    html_body = _email_page('Unassigned token used', body)
    return subject, "\n".join(text), html_body


# Send alert email about a member swiping in
# but is not in good standing
def send_payment_alert_email(sub_id=None):
    stripe_info = identity.stripe.get_realtime_stripe_info(sub_id)
    member = get_member(stripe_info['stripe_id'])

    if config.SMTP_SEND_EMAIL:
        app.logger.info("Sending alert email regarding a delinquent door swipe")
        _send_email(*build_door_access_alert(member, stripe_info, False, _swipe_time()))
    else:
        log_message = "[EMAIL DISABLED] - Logging swipe event for delinquent member %s" % (stripe_info['stripe_id'],)
        app.logger.info(log_message)


# Send an alert email about a valid door access event
def send_door_access_alert_email(sub_id=None):
    stripe_info = identity.stripe.get_realtime_stripe_info(sub_id)
    member = get_member(stripe_info['stripe_id'])

    if config.SMTP_SEND_EMAIL:
        app.logger.info("[DOOR ACCESS ALERT] - %s swiped in" % (member['full_name'],))
        _send_email(*build_door_access_alert(member, stripe_info, True, _swipe_time()))
    else:
        log_message = "[EMAIL DISABLED] - Logging swipe event for valid member %s" % (stripe_info['stripe_id'],)
        app.logger.info(log_message)


# Send alert email about a rfid token swiping in
# but is not assigned to a member in the system
def send_na_stripe_id_alert_email(rfid_id_token_hex=None):
    if config.SMTP_SEND_EMAIL:
        app.logger.info("Sending alert email regarding an unassigned token swipe")
        _send_email(*build_unassigned_token_alert(rfid_id_token_hex, _swipe_time()))
    else:
        log_message = "[EMAIL DISABLED] - The token %s is being used to swipe in but is not attached to a member" % (
            rfid_id_token_hex,)
        app.logger.info(log_message)


# Returns True if user has an RFID token in the access control system
def member_has_authorized_rfid(stripe_id=None):
    try:
        db = get_db()
        cur = db.cursor()
        stmt = "select count(*) from rfid_tokens where stripe_id = %s"
        cur.execute(stmt, (stripe_id,))
        entry = cur.fetchone()

        if entry[0] > 0:
            return True
        else:
            return False
    except:
        return False


# Get a member's discord nickname for displaying on Kiosk
def get_member_discord_nickname(discord_username=None):

    if discord_username == "None" or discord_username == "":
        return "No Discord Username"

    # member is still using old discord name
    if "#" in discord_username:
        (username, discriminator) = discord_username.split("#")
        encoded_name = urllib.parse.quote(username)
    else:
        encoded_name = urllib.parse.quote(discord_username)

    GUILD_ID = app.config['DISCORD_GUILD_ID']
    TOKEN = app.config['DISCORD_BOT_TOKEN']

    headers={'Authorization': f'Bot {TOKEN}', 'Content-Type': 'application/json'}
    url = f'https://discord.com/api/guilds/{GUILD_ID}/members/search?limit=1&query={encoded_name}'
    results = requests.get(url,headers=headers)

    if len(results.json()) > 0:
        user = results.json()[0]
        if user['nick'] == None:
            if user['user']['global_name'] == None:
                return user['user']['username']
            else:
                return user['user']['global_name']
        else:
            return user['nick']
    else:
        return "No Discord Username"
    

# Convert a given member's discord username 
# (either with or without the #discriminator)
# into their 18 digit discord id
def get_member_discord_id(discord_username=None):

    if discord_username == "None" or discord_username == "":
        return "000000000000000000"

    if "#" in discord_username:
        (username, discriminator) = discord_username.split("#")
        encoded_name = urllib.parse.quote(username)
    else:
        encoded_name = urllib.parse.quote(discord_username)

    GUILD_ID = app.config['DISCORD_GUILD_ID']
    TOKEN = app.config['DISCORD_BOT_TOKEN']

    url = f'https://discord.com/api/v10/guilds/{GUILD_ID}/members/search?limit=10&query={encoded_name}'
    result = requests.get(url, headers={'Authorization': f'Bot {TOKEN}', 'Content-Type': 'application/json'})

    if result.json() != []:
        return result.json()[0]['user']['id']
    else:
        return "000000000000000000"

# Discord's entity_type for an event held somewhere other than a voice or stage channel
DISCORD_EVENT_EXTERNAL = 3
DISCORD_EVENT_STATUS = {1: 'SCHEDULED', 2: 'ACTIVE', 3: 'COMPLETED', 4: 'CANCELED'}
DISCORD_EVENTS_CACHE_SECONDS = 300
SHOP_TIMEZONE = zoneinfo.ZoneInfo('America/Los_Angeles')
SORT_LAST = datetime.datetime.max.replace(tzinfo=datetime.timezone.utc)
_discord_events_cache = {'fetched_at': 0, 'events': []}


# Discord gives event times in UTC; convert one to the shop's local time, same ISO format
def discord_time_to_local(timestamp=None):
    if not timestamp:
        return None
    return datetime.datetime.fromisoformat(timestamp).astimezone(SHOP_TIMEZONE).isoformat()


# The guild's scheduled events (Discord only returns upcoming and in-progress ones),
# soonest first. /api/public_stats is public, so only public event details are kept,
# and the list is cached so page views don't each call Discord.
def get_discord_scheduled_events():
    if time.time() - _discord_events_cache['fetched_at'] < DISCORD_EVENTS_CACHE_SECONDS:
        return _discord_events_cache['events']

    GUILD_ID = app.config['DISCORD_GUILD_ID']
    TOKEN = app.config['DISCORD_BOT_TOKEN']
    url = f'https://discord.com/api/v10/guilds/{GUILD_ID}/scheduled-events?with_user_count=true'

    try:
        result = requests.get(url, headers={'Authorization': f'Bot {TOKEN}'}, timeout=10)
        result.raise_for_status()
        raw_events = result.json()
    except (requests.RequestException, ValueError) as e:
        app.logger.warning("[DISCORD] - could not fetch scheduled events: %s" % e)
        # Serve the last good list rather than nothing; retry on the next request
        return _discord_events_cache['events']

    events = []
    for e in raw_events:
        if e.get('entity_type') == DISCORD_EVENT_EXTERNAL:
            location = (e.get('entity_metadata') or {}).get('location')
        else:
            location = 'Discord'
        events.append({
            'id': e['id'],
            'name': e.get('name'),
            'description': e.get('description'),
            'start_time': discord_time_to_local(e.get('scheduled_start_time')),
            'end_time': discord_time_to_local(e.get('scheduled_end_time')),
            'status': DISCORD_EVENT_STATUS.get(e.get('status'), 'UNKNOWN'),
            'location': location,
            'interested_count': e.get('user_count', 0),
            'url': f'https://discord.com/events/{GUILD_ID}/{e["id"]}',
        })
    events.sort(key=lambda ev: datetime.datetime.fromisoformat(ev['start_time']) if ev['start_time'] else SORT_LAST)

    _discord_events_cache['events'] = events
    _discord_events_cache['fetched_at'] = time.time()
    return events


# Remove a discord role from a member
def unassign_discord_role(role_id=None, discord_id=None):
    GUILD_ID = app.config['DISCORD_GUILD_ID']
    TOKEN = app.config['DISCORD_BOT_TOKEN']
    app.logger.info("[DISCORD] - unassigning role %s to user %s" % (role_id, discord_id))
    url = f'https://discord.com/api/v10/guilds/{GUILD_ID}/members/{discord_id}/roles/{role_id}'
    result = requests.delete(url, headers={'Authorization': f'Bot {TOKEN}', 'Content-Type': 'application/json'})
    return result


# Assign a discord role to a member
def assign_discord_role(role_id=None, discord_id=None):
    GUILD_ID = app.config['DISCORD_GUILD_ID']
    TOKEN = app.config['DISCORD_BOT_TOKEN']
    app.logger.info("[DISCORD] - assigning role %s to user %s" % (role_id, discord_id))
    url = f'https://discord.com/api/v10/guilds/{GUILD_ID}/members/{discord_id}/roles/{role_id}'
    result = requests.put(url, headers={'Authorization': f'Bot {TOKEN}', 'Content-Type': 'application/json'})
    return result


# Manual process to remove all Vetted and Paid discord roles
# from ALL users
def m_remove_discord_roles():
    GUILD_ID = app.config['DISCORD_GUILD_ID']
    TOKEN = app.config['DISCORD_BOT_TOKEN']

    url = f'https://discord.com/api/v10/guilds/{GUILD_ID}/members?limit=999'
    result = requests.get(url, headers={'Authorization': f'Bot {TOKEN}', 'Content-Type': 'application/json'})

    for y in result.json():
        unassign_discord_role(role_id=app.config["DISCORD_ROLE_PAID_MEMBER"], discord_id=y['user']['id'])

        # Don't remove VegasVader 
        if y['user']['id'] != "494679297215430657":
            unassign_discord_role(role_id=app.config["DISCORD_ROLE_VETTED_MEMBER"], discord_id=y['user']['id'])


# Manual process to add Vetted and Paid discord roles
# to correct users
def m_add_all_discord_roles():
    with app.app_context():
        db = get_db()
        cur = db.cursor()

        # Get discord handles for Vetted Members
        stmt = 'select discord_username from members where IS_VETTED = "VETTED" and discord_username IS NOT NULL'
        cur.execute(stmt)
        for member in cur.fetchall():
            discord_id = get_member_discord_id(member[0])
            assign_discord_role(app.config["DISCORD_ROLE_VETTED_MEMBER"], discord_id)
            time.sleep(5)

        # Get discord handles for ACTIVE Members with valid Subscription Plans
        stmt = 'select m.discord_username, m.stripe_id, sc.subscription_description from members m, stripe_cache sc ' \
               'where m.stripe_id = sc.stripe_id AND m.member_status = "ACTIVE" and m.discord_username IS NOT NULL '
        cur.execute(stmt)
        for member in cur.fetchall():
            discord_id = get_member_discord_id(member[0])
            assign_discord_role(app.config["DISCORD_ROLE_PAID_MEMBER"], discord_id)
            time.sleep(5)


# Convert a given stripe_id to its current subscription_id
def get_subscription_id_from_stripe_cache(stripe_id=None):
    db = get_db()
    cur = db.cursor()
    sql_stmt = "select subscription_id from stripe_cache where stripe_id = %s"
    cur.execute(sql_stmt, (stripe_id,))
    subscription_id = cur.fetchall()
    if subscription_id == ():
        return "NA"
    else:
        return subscription_id[0][0]


# Inactive members with no Stripe subscription can't be reactivated until they
# resubscribe, so their record is read-only
def member_is_read_only(stripe_id=None):
    cur = get_db().cursor()
    cur.execute("select member_status from members where stripe_id = %s", (stripe_id,))
    row = cur.fetchone()
    if row is None or row[0] != "INACTIVE":
        return False
    subscription_id = get_subscription_id_from_stripe_cache(stripe_id)
    return not subscription_id or subscription_id == "NA"


# Check one new token's EB ID, hex value and, optionally, its decimal value.
# Returns ((eb_id, rfid_token_hex), None) when valid, or (None, error)
def parse_rfid_token(eb_id, rfid_token_hex, token_decimal=None):
    eb_id, rfid_token_hex = eb_id.strip(), rfid_token_hex.strip().upper()

    if not eb_id.isdigit():
        return None, "EB ID \"%s\" is not a number" % eb_id

    try:
        token_value = int(rfid_token_hex, 16)
    except ValueError:
        return None, "\"%s\" is not a hex token" % rfid_token_hex

    if token_decimal is not None and (not token_decimal.isdigit() or int(token_decimal) != token_value):
        return None, "decimal %s doesn't match hex %s (which is %d)" % (token_decimal, rfid_token_hex, token_value)

    return (int(eb_id), rfid_token_hex), None


# Parse pasted rows of "EB ID, hex token[, decimal token]", separated by tabs, spaces or commas.
# Returns (tokens, errors); tokens is a list of (eb_id, rfid_token_hex) and is only usable when errors is empty
def parse_bulk_rfid_tokens(text):
    tokens, errors = [], []
    seen_eb_ids, seen_hex = {}, {}

    for line_no, line in enumerate(text.splitlines(), start=1):
        fields = line.replace(',', ' ').split()
        if not fields:
            continue

        if len(fields) not in (2, 3):
            errors.append("Line %d: expected EB ID, hex token and an optional decimal token, got \"%s\""
                          % (line_no, line.strip()))
            continue

        token, error = parse_rfid_token(*fields)
        if error:
            errors.append("Line %d: %s" % (line_no, error))
            continue

        eb_id, rfid_token_hex = token
        if eb_id in seen_eb_ids:
            errors.append("Line %d: EB ID %d is also on line %d" % (line_no, eb_id, seen_eb_ids[eb_id]))
            continue
        if rfid_token_hex in seen_hex:
            errors.append("Line %d: token %s is also on line %d" % (line_no, rfid_token_hex, seen_hex[rfid_token_hex]))
            continue

        seen_eb_ids[eb_id] = line_no
        seen_hex[rfid_token_hex] = line_no
        tokens.append((eb_id, rfid_token_hex))

    if not tokens and not errors:
        errors.append("Paste at least one row")

    return tokens, errors


# Insert one or more new RFID tokens, or none of them if any EB ID or token is already in use.
# Returns a list of errors, empty on success
def insert_new_rfid_token_records(tokens, rfid_token_comment="PRIMARY"):
    db = get_db()
    cur = db.cursor()

    errors = []
    for eb_id, rfid_token_hex in tokens:
        cur.execute("select eb_id from rfid_tokens where rfid_token_hex = %s", (rfid_token_hex,))
        row = cur.fetchone()
        if row:
            errors.append("Token %s is already in the system (EB ID %s)" % (rfid_token_hex, row[0]))
        cur.execute("select rfid_token_hex from rfid_tokens where eb_id = %s", (eb_id,))
        row = cur.fetchone()
        if row:
            errors.append("EB ID %d is already used by token %s" % (eb_id, row[0]))

    if errors:
        return errors

    cur.executemany("insert into rfid_tokens (eb_id,rfid_token_hex,rfid_token_comment,eb_status) "
                    "values (%s,%s,%s,%s)",
                    [(eb_id, rfid_token_hex, rfid_token_comment, "ACTIVE") for eb_id, rfid_token_hex in tokens])
    db.commit()
    return []


# Attach a RFID token to a member
def assign_rfid_token(eb_id=None, stripe_id=None):
    db = get_db()
    cur = db.cursor()
    sql_stmt = "update rfid_tokens set stripe_id = %s, status = 'ASSIGNED' where eb_id = %s"
    cur.execute(sql_stmt, (stripe_id, eb_id))
    db.commit()


# Detach a RFID token from a member
def unassign_rfid_token(eb_id):
    db = get_db()
    cur = db.cursor()
    sql_stmt = "update rfid_tokens set stripe_id = NULL, status = 'UNASSIGNED' where eb_id = %s"
    cur.execute(sql_stmt, (eb_id,))
    db.commit()


# Get a list of unassigned tokens
def get_unassigned_rfid_tokens():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = 'select eb_id, rfid_token_hex, created_on, eb_status from rfid_tokens where status = "UNASSIGNED" order by eb_id'
    cur.execute(sql_stmt)
    return cur.fetchall()

# Get a list of assigned tokens
def get_assigned_rfid_tokens():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = 'select r.eb_id, r.rfid_token_hex, r.rfid_token_comment, r.created_on, r.eb_status, r.status, m.full_name, m.stripe_id from rfid_tokens r, members m where r.stripe_id = m.stripe_id order by r.eb_id'
    cur.execute(sql_stmt)
    return cur.fetchall()

# Get all the RFID Tokens in the system
def get_all_rfid_tokens():
    tokens = {}
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql = """select r.rfid_token_hex,r.eb_id, r.eb_status, sc.full_name, r.status, r.stripe_id 
        from rfid_tokens r, stripe_cache sc where r.stripe_id = sc.stripe_id order 
        by r.eb_id, sc.full_name"""
    
    cur.execute(sql)
    return(cur.fetchall())

# Get the attributes for a given token
def get_rfid_token_attributes(rfid_token_hex=None):
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = 'select * from rfid_tokens where rfid_token_hex = %s'
    cur.execute(sql_stmt, (rfid_token_hex,))
    return cur.fetchone()


# Update RFID Token Attributes
def update_rfid_token_attributes(request=None):
    eb_status = request.form.get("eb_status")
    system_status = request.form.get("system_status")
    rfid_token_comment = request.form.get("rfid_token_comment")
    rfid_token_hex = request.form.get("rfid_token_hex")
    eb_id = request.form.get("eb_id")

    if eb_status == "INACTIVE":
        eb_id = None

    if eb_id == "None":
        eb_id = None

    db = get_db()
    cur = db.cursor()
    sql_stmt = 'update rfid_tokens set eb_status = %s, status = %s, rfid_token_comment = %s, eb_id = %s where ' \
               'rfid_token_hex = %s '
    cur.execute(sql_stmt, (eb_status, system_status, rfid_token_comment, eb_id, rfid_token_hex))

    db.commit()


# Get a list of users to assign a RFID (need to be VETTED and ACTIVE)
def get_members_for_rfid_association():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = "select m.stripe_id, sc.full_name, sc.email, m.is_vetted from members m, stripe_cache sc where " \
               "m.stripe_id = sc.stripe_id and m.member_status = 'ACTIVE' and is_vetted = 'VETTED'"
    cur.execute(sql_stmt)
    return cur.fetchall()


# Return the list of members who need onboarding
def get_members_to_onboard():
    entries_x = []

    db = get_db()
    cur = db.cursor()

    sql_stmt = """
        SELECT
            stripe_id, 
            created_on, 
            email, 
            full_name,
            last_payment_status,
            subscription_description,
            subscription_status
        FROM 
            stripe_cache 
        WHERE
            stripe_id 
        NOT IN
            (SELECT stripe_id FROM members) 
        ORDER BY 
            subscription_description, full_name asc
    """
    cur.execute(sql_stmt)
    rows = cur.fetchall()

    for row in rows:

        entry_dict = dict(
            stripe_id=row[0],
            stripe_email=row[2],
            drupal_legal_name=row[3],
            stripe_last_payment_status=row[4],
            stripe_subscription_description=row[5],
            stripe_subscription_status=row[6])

        entries_x.append(entry_dict)

    return entries_x


# Get a list of on-boarded, INACTIVE members
def get_inactive_members():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = """
            SELECT 
            m.stripe_id,
            m.full_name,
            m.is_vetted,
            m.changed_on,
            COALESCE(s.discord_username, m.discord_username) AS discord_username,
            s.subscription_id,
            s.subscription_description,
            s.subscription_status,
            s.last_payment_status
        FROM
            members m
        LEFT JOIN
            stripe_cache s on s.stripe_id = m.stripe_id
        WHERE
            m.member_status = "INACTIVE"
        ORDER BY
            s.subscription_description desc
    """

    cur.execute(sql_stmt)
    members = cur.fetchall()

    return members


# The badge for a VCarve Pro license seat. Its member list is kept by hand on Vectric's
# site, so offboarding asks for confirmation that the member was taken off it.
VCARVE_BADGE = 'VCarve Pro License'


# Members without a Stripe subscription who still have access:
# ACTIVE, VETTED or holding RFID token(s) still on the door controller (EB ID set).
# has_vcarve says whether they hold a VCarve Pro license seat.
def get_members_to_offboard():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = """
        SELECT
            m.stripe_id,
            m.full_name,
            m.member_status,
            m.is_vetted,
            m.discord_username,
            m.changed_on,
            EXISTS (select 1 from member_badges mb join badges b on b.badge_id = mb.badge_id
                    where mb.stripe_id = m.stripe_id and b.name = %s) AS has_vcarve
        FROM
            members m
        WHERE
            m.stripe_id NOT IN (select stripe_id from stripe_cache where stripe_id is not null)
        AND
            (m.member_status = "ACTIVE" OR m.is_vetted = "VETTED" OR
             EXISTS (select 1 from rfid_tokens r where r.stripe_id = m.stripe_id and r.eb_id is not null))
        ORDER BY
            m.full_name
    """
    cur.execute(sql_stmt, (VCARVE_BADGE,))
    members = cur.fetchall()

    for m in members:
        m['has_vcarve'] = bool(m['has_vcarve'])
        cur.execute("select rfid_token_hex, eb_id, eb_status, rfid_token_comment from rfid_tokens "
                    "where stripe_id = %s and eb_id is not null", (m['stripe_id'],))
        m['rfid_tokens'] = cur.fetchall()

    return members


# Active members whose subscription is past_due or unpaid
def get_members_in_bad_standing():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = """
        SELECT
            m.stripe_id,
            COALESCE(s.full_name, m.full_name) AS full_name,
            s.email,
            s.subscription_description,
            s.subscription_status,
            s.last_payment_status
        FROM
            members m
        JOIN
            stripe_cache s on s.stripe_id = m.stripe_id
        WHERE
            m.member_status = "ACTIVE"
        AND
            s.subscription_status in ("past_due", "unpaid")
        ORDER BY
            s.subscription_status, full_name
    """
    cur.execute(sql_stmt)
    return cur.fetchall()


# Revoke vetted status, deactivate RFID token(s) and remove Discord roles.
# Returns a list of (step, ok, detail) for the results page
def offboard_member(stripe_id=None):
    results = []
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)

    cur.execute("select full_name, discord_username from members where stripe_id = %s", (stripe_id,))
    member = cur.fetchone()

    cur.execute("update members set member_status = 'INACTIVE', is_vetted = 'NOT VETTED' where stripe_id = %s",
                (stripe_id,))
    results.append(("Member status", True, "Set to INACTIVE / NOT VETTED"))

    # Members keep their tokens; they're deactivated and taken off the door controller (EB ID cleared)
    cur.execute("select rfid_token_hex, eb_id from rfid_tokens where stripe_id = %s and eb_id is not null",
                (stripe_id,))
    tokens = cur.fetchall()
    cur.execute("update rfid_tokens set eb_status = 'INACTIVE', eb_id = NULL where stripe_id = %s and "
                "eb_id is not null", (stripe_id,))
    db.commit()

    if tokens:
        token_list = ", ".join("%s (EB ID %s)" % (t['rfid_token_hex'], t['eb_id']) for t in tokens)
        results.append(("RFID token(s)", True, "Set INACTIVE and cleared EB ID: " + token_list))
    else:
        results.append(("RFID token(s)", True, "Member had no tokens on the door controller"))

    # The admin confirmed they're off Vectric's member list; free the seat here too
    cur.execute("delete mb from member_badges mb join badges b on b.badge_id = mb.badge_id "
                "where mb.stripe_id = %s and b.name = %s", (stripe_id, VCARVE_BADGE))
    had_vcarve = cur.rowcount > 0
    db.commit()
    if had_vcarve:
        results.append(("VCarve Pro license", True,
                        "Removed from the VCarve Pro member list (confirmed by you) and the %s badge removed"
                        % (VCARVE_BADGE,)))
    else:
        results.append(("VCarve Pro license", True, "Member had no VCarve Pro license seat"))

    app.logger.info("[OFFBOARD] - User %s offboarded %s, tokens: %s" % (
        session.get('email'), stripe_id, [t['rfid_token_hex'] for t in tokens]))

    discord_username = member['discord_username'] if member else None

    if not app.config["DISCORD_MANAGE_ROLES"]:
        results.append(("Discord roles", False, "Discord role management is disabled, remove roles manually"))
    elif discord_username in (None, "", "None"):
        results.append(("Discord roles", True, "Member has no Discord username"))
    else:
        try:
            discord_id = get_member_discord_id(discord_username)
            if discord_id == "000000000000000000":
                results.append(("Discord roles", False,
                                "%s not found in the Discord server, remove roles manually" % (discord_username,)))
            else:
                failed = []
                for role in ("DISCORD_ROLE_PAID_MEMBER", "DISCORD_ROLE_VETTED_MEMBER"):
                    r = unassign_discord_role(app.config[role], discord_id)
                    if r.status_code != 204:
                        failed.append("%s (HTTP %s)" % (role, r.status_code))
                if failed:
                    results.append(("Discord roles", False, "Failed to remove: " + ", ".join(failed)))
                else:
                    results.append(("Discord roles", True, "Removed Paid and Vetted roles from " + discord_username))
        except Exception as e:
            app.logger.info("[OFFBOARD] - Discord error for %s: %s" % (stripe_id, e))
            results.append(("Discord roles", False, "Error talking to Discord (%s), remove roles manually" % (e,)))

    return results


# Fetch the rfid_token(s) for a user
def get_member_rfid_tokens(stripe_id=None):
    db = get_db()
    cur = db.cursor()
    sql_stmt = "select rfid_token_hex from rfid_tokens where stripe_id = %s"
    cur.execute(sql_stmt, (stripe_id,))

    rfid_tokens = []

    for entry in cur.fetchall():
        rfid_tokens.append(entry[0])

    return ", ".join(rfid_tokens)


# Granted door swipes for a member: totals per year, and per month for the current year
def get_member_swipe_history(stripe_id=None):
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    today = datetime.date.today()

    cur.execute('''
        SELECT
            YEAR(created_on) AS year,
            COUNT(*) AS swipes,
            COUNT(DISTINCT DATE(created_on)) AS days_visited
        FROM event_log
        WHERE stripe_id = %s AND event_type = "ACCESS_GRANT"
        GROUP BY YEAR(created_on)
        ORDER BY year DESC''', (stripe_id,))
    years = cur.fetchall()

    cur.execute('''
        SELECT
            MONTH(created_on) AS month,
            COUNT(*) AS swipes,
            COUNT(DISTINCT DATE(created_on)) AS days_visited
        FROM event_log
        WHERE stripe_id = %s AND event_type = "ACCESS_GRANT" AND created_on >= %s
        GROUP BY MONTH(created_on)''', (stripe_id, datetime.date(today.year, 1, 1)))
    by_month = {r['month']: r for r in cur.fetchall()}

    # Every month from January to now, including months with no swipes
    months = []
    for m in range(1, today.month + 1):
        r = by_month.get(m, {})
        months.append({
            'month': datetime.date(today.year, m, 1).strftime('%B'),
            'swipes': r.get('swipes', 0),
            'days_visited': r.get('days_visited', 0)
        })

    return {'year': today.year, 'years': years, 'months': months}


# Insert a newly on-boarded member into the system
def insert_new_member(stripe_id=None, r=None):

    insert_data = (
        stripe_id,
        'ACTIVE',
        r.form.get('full_name'),
        r.form.get('discord_username'),
        r.form.get('mobile'),
        r.form.get('emergency_contact_name'),
        r.form.get('emergency_contact_mobile'),
        r.form.get('is_vetted', 'NOT VETTED'),
        r.form.get('locker_num'),
        # Blank falls back to the column default
        r.form.get('led_color') or '#000000,#000000'
    )

    db = connect_db()
    cur = db.cursor()
    cur.execute(
        'insert into members (stripe_id, member_status, full_name, discord_username, mobile,'
        'emergency_contact_name, emergency_contact_mobile, is_vetted, locker_num, led_color, email)'
        'values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,(select email from stripe_cache where stripe_id = %s))',
        insert_data + (stripe_id,))
    copy_waiver_from_stripe_cache(cur, stripe_id)
    db.commit()
    db.close()
    
    if app.config["DISCORD_MANAGE_ROLES"] and r.form.get('discord_username') != None:

        discord_id = get_member_discord_id(r.form.get('discord_username'))
        pm = app.config["DISCORD_ROLE_PAID_MEMBER"]
        vm = app.config["DISCORD_ROLE_VETTED_MEMBER"]

        # Add Paid Member Role
        assign_discord_role(pm,discord_id)

        # Add Vetted Member Role if the member is vetted
        if r.form.get('is_vetted') == "VETTED":
            assign_discord_role(vm,discord_id)

    return True


def get_new_member(stripe_id=None):
        db = connect_db()
        cur = db.cursor(MySQLdb.cursors.DictCursor)
        sql_stmt = 'select stripe_id, email, full_name, last_payment_status, subscription_description, ' \
                'subscription_status, discord_username from stripe_cache where stripe_id = %s '
        cur.execute(sql_stmt, (stripe_id,))
        member = cur.fetchall()[0]

        return member

# Fetch a member 'object'
def get_member(stripe_id=None):

    member = {}
    subscription_id = get_subscription_id_from_stripe_cache(stripe_id)

    db = get_db()
    cur = db.cursor()
    if subscription_id in ("NA", None):
        # Members without an active subscription aren't in stripe_cache, so there's nothing to fetch
        app.logger.info("[STRIPE] - no subscription found for %s, skipping real-time update" % (stripe_id,))
        member["stripe_status"] = "NO SUBSCRIPTION"
        member["stripe_plan"] = "NO SUBSCRIPTION"
        member["stripe_email"] = None
    elif config.STRIPE_FETCH_REALTIME_UPDATES:
        app.logger.info("[STRIPE] - updating real-time stripe information for %s" % (stripe_id,))
        stripe_info = identity.stripe.get_realtime_stripe_info(subscription_id)

        member["stripe_status"] = stripe_info['stripe_subscription_status'].upper()
        member['stripe_plan'] = stripe_info['stripe_subscription_description'].upper()
        member['stripe_email'] = stripe_info['stripe_email']

        sql_stmt = 'update stripe_cache set last_payment_status = %s, subscription_status = %s WHERE ' \
                   'stripe_id = %s '
        cur.execute(sql_stmt,
                    (stripe_info['stripe_last_payment_status'], stripe_info['stripe_subscription_status'], stripe_id))
        db.commit()
    else:
        app.logger.info('STRIPE_FETCH_REALTIME_UPDATES set to false, user Stripe status not updated.')

    sql_stmt = """
            SELECT 
                m.stripe_id,
                m.member_status,
                m.is_vetted,
                m.created_on,
                m.changed_on,
                m.locker_num,
                m.led_color,
                m.mobile,
                m.emergency_contact_name,
                m.emergency_contact_mobile,
                COALESCE(sc.full_name, m.full_name) AS full_name,
                COALESCE(sc.email, m.email) AS email,
                sc.subscription_status,
                sc.last_payment_status,
                COALESCE(sc.discord_username, m.discord_username, '') AS discord_username,
                m.vetting_doc IS NOT NULL AS has_vetting_doc,
                m.waiver_signed_name,
                m.waiver_signed_at,
                m.waiver_version,
                m.waiver_esign_consent
            FROM
                members m
            LEFT JOIN
                stripe_cache sc ON sc.stripe_id = m.stripe_id
            WHERE
                m.stripe_id = %s
            """
    
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    cur.execute(sql_stmt, (stripe_id,))
    entries = cur.fetchall()
    entry = entries[0]
    
    member.update(entry)

    member['rfid_tokens'] = get_member_rfid_tokens(stripe_id)
    member["stripe_subscription_id"] = subscription_id
    member["door_access"] = member_has_authorized_rfid(stripe_id)
    member["kiosk_username"] = get_member_discord_nickname(member["discord_username"])
    member["badges"] = get_member_badges(stripe_id)

    return member


# Store a member's signed Vetted Membership PDF, replacing any existing one
def update_member_vetting_doc(stripe_id=None, pdf=None):
    db = get_db()
    cur = db.cursor()
    cur.execute("update members set vetting_doc = %s where stripe_id = %s", (pdf, stripe_id))
    db.commit()


# Update an existing member 'object'
def update_member(request=None):
    db = connect_db()
    cur = db.cursor()

    stripe_id = request.form.get('stripe_id')

    update_data = (
        request.form.get('member_status'),
        request.form.get('is_vetted', 'NOT VETTED'),
        request.form.get('mobile'),
        request.form.get('emergency_contact_name'),
        request.form.get('emergency_contact_mobile'),
        request.form.get('locker_num'),
        request.form.get('led_color'),
        stripe_id
    )

    sql_stmt = 'update members set member_status=%s,is_vetted=%s,mobile=%s,' \
               'emergency_contact_name=%s,emergency_contact_mobile=%s,locker_num=%s,' \
               'led_color=%s where stripe_id=%s'

    try:
        x = cur.execute(sql_stmt, update_data)
    except Exception as e:
        print(e)

    db.commit()
    db.close()

    if app.config["DISCORD_MANAGE_ROLES"] and request.form.get('discord_username') != "":

        discord_id = get_member_discord_id(request.form.get('discord_username'))
        pm = app.config["DISCORD_ROLE_PAID_MEMBER"]
        vm = app.config["DISCORD_ROLE_VETTED_MEMBER"]

        # Add Paid Member Role
        assign_discord_role(pm,discord_id)

        # Add Vetted Member Role if the member is vetted
        if request.form.get('is_vetted') == "VETTED":
            assign_discord_role(vm,discord_id)
        else:
            unassign_discord_role(vm,discord_id)


# Push log event into database
def insert_log_event(request=None):
    rfid_token_hex = request.form['badge']
    swipe_status = request.form['result']

    if swipe_status == "granted":
        event_type = "ACCESS_GRANT"
    elif swipe_status == "denied":
        event_type = "ACCESS_DENY"
    else:
        # be defensive, only granted or denied will be processed, all others rejected
        app.logger.info('insert_log_event() received invalid event type. Got "' + swipe_status +
                        '", expecting "granted" or "denied"')
        quit()

    # Default log values
    stripe_id = "NA"
    rfid_token_comment = "NONE"
    member = {
        'name': 'NA', 
        'handle': 'unknown ' + swipe_status, 
        'color': 'red', 
        'event_type': event_type
    }

    db = get_db()
    cur = db.cursor()

    sql_stmt = "select stripe_id, rfid_token_comment, eb_id from rfid_tokens where rfid_token_hex = %s"
    cur.execute(sql_stmt, (rfid_token_hex,))
    entry = cur.fetchone()
    
    if entry != None:
        # An unassigned token has a NULL stripe_id, but event_log.stripe_id is NOT NULL
        stripe_id = entry[0] or "NA"
        rfid_token_comment = entry[1]

        sql_stmt = "select sc.full_name, sc.discord_username from stripe_cache sc where sc.stripe_id = %s"
        cur.execute(sql_stmt, (stripe_id,))
        member_tmp = cur.fetchone()

        if member_tmp != None:
            color = 'yellow'
     
            handle = get_member_discord_nickname(member_tmp[1])
            if handle == "No Discord Username":
                handle = member_tmp[0].split(" ")[0]
            
            member['name'] = member_tmp[0]
            member['handle'] = handle
            member['color'] = color
            member['badge'] = rfid_token_hex

    post_alert(member)

    sql_stmt = 'insert into event_log (stripe_id, rfid_token_hex, event_type, rfid_token_comment) values (%s,%s,%s,%s)'
    cur.execute(sql_stmt, (stripe_id, rfid_token_hex, event_type, rfid_token_comment))
    db.commit()


    if config.STRIPE_FETCH_REALTIME_UPDATES:
        subscription_id = get_subscription_id_from_stripe_cache(stripe_id)
        
        if subscription_id == 'NA':
            # Send alert email about a rfid token swiping in but is not assigned to a member in the system
            send_na_stripe_id_alert_email(rfid_token_hex)
        else:
            sub_id = get_subscription_id_from_stripe_cache(stripe_id)
    
            if identity.stripe.member_is_in_good_standing(sub_id):
                # Send alert email about a member in good standing
                send_door_access_alert_email(sub_id)
            else:
                # Send alert email about a member swiping in but is not in good standing
                send_payment_alert_email(sub_id)
    else:
        app.logger.info('STRIPE_FETCH_REALTIME_UPDATES set to false, no door alert emails sent.')


def post_alert(data):
    if hasattr(config, 'ALERT_URLS'):
        for url in config.ALERT_URLS:
            try:
                http_result = requests.post(config.ALERT_URLS[url], data=data, verify=False)
                app.logger.info('Success posted to' + str(url) + ' at "' + str(config.ALERT_URLS[url]) +
                                '", got response: ' + str(http_result))
            except Exception as e:
                app.logger.info("ERROR: POST to " + str(url) + " Error was: " + str(e))
    else:
        app.logger.info('post_alert() called, but no URLs declared in ALERT_URLS in config.')


# Get latest n rows from the event log (default is 100)
def get_event_log(n=100):
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = f'''
        select 
            event_log.event_id,
            event_log.stripe_id,
            event_log.rfid_token_hex,
            event_log.created_on,
            event_log.event_type,
            members.full_name,
            event_log.rfid_token_comment
        from 
            event_log
        LEFT JOIN members
        ON
            event_log.stripe_id = members.stripe_id
        ORDER BY 
            event_log.event_id desc
        LIMIT {n}'''
    
    cur.execute(sql_stmt)
    return cur.fetchall()


# Top members by granted door swipes since January 1st of the current year
def get_top_logins(n=10):
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    sql_stmt = '''
        SELECT
            e.stripe_id,
            m.full_name,
            COUNT(*) AS logins,
            COUNT(DISTINCT DATE(e.created_on)) AS days_visited,
            MAX(e.created_on) AS last_login
        FROM
            event_log e
        JOIN members m
        ON
            e.stripe_id = m.stripe_id
        WHERE
            e.event_type = "ACCESS_GRANT"
        AND
            e.created_on >= MAKEDATE(YEAR(CURDATE()), 1)
        GROUP BY
            e.stripe_id, m.full_name
        ORDER BY
            logins DESC
        LIMIT %s'''

    cur.execute(sql_stmt, (n,))
    return cur.fetchall()


# Get public membership statistics
def get_public_stats():
    stats = {
        # On the Free Membership plan, or on another plan with a 100% off coupon
        'total_free': {
            'count': 0,
            'sql': 'select count(*) from stripe_cache where subscription_description = "Free Membership" '
                   'or coupon_percent_off = 100'
        },
        'total_need_onboarding': {
            'count': 0,
            'sql': 'select count(*) FROM stripe_cache WHERE stripe_id NOT IN (SELECT stripe_id FROM members)'
        },
        # Inactive members with a subscription, the "Need Reactivation" section of reactivate.html
        'total_need_reactivation': {
            'count': 0,
            'sql': 'SELECT COUNT(*) FROM members m JOIN stripe_cache s ON s.stripe_id = m.stripe_id '
                   'WHERE m.member_status = "INACTIVE" AND s.subscription_id IS NOT NULL'
        },
        # Same criteria as get_members_to_offboard()
        'total_need_offboarding': {
            'count': 0,
            'sql': 'SELECT COUNT(*) FROM members m WHERE m.stripe_id NOT IN (SELECT stripe_id FROM stripe_cache '
                   'WHERE stripe_id IS NOT NULL) AND (m.member_status = "ACTIVE" OR m.is_vetted = "VETTED" OR '
                   'EXISTS (SELECT 1 FROM rfid_tokens r WHERE r.stripe_id = m.stripe_id AND r.eb_id IS NOT NULL))'
        },
        'total_vetted': {
            'count': 0,
            'sql': 'SELECT COUNT(*) FROM stripe_cache WHERE stripe_id IN (SELECT stripe_id FROM members WHERE IS_VETTED = "VETTED" AND member_status = "ACTIVE");'
        },
        # Active members, vetted or not, with a Stripe subscription
        'total_active_members': {
            'count': 0,
            'sql': 'SELECT COUNT(*) FROM stripe_cache WHERE stripe_id IN (SELECT stripe_id FROM members WHERE member_status = "ACTIVE");'
        },
        'total_not_vetted': {
            'count': 0,
            'sql': 'SELECT COUNT(*) FROM stripe_cache WHERE stripe_id IN (SELECT stripe_id FROM members WHERE IS_VETTED = "NOT VETTED" AND member_status = "ACTIVE");'
        },
        # Members with a 100% off coupon aren't charged, so a failed payment isn't an issue.
        # coupon_percent_off is NULL without a coupon, hence the IS NULL
        'total_failed_payment': {
            'count': 0,
            'sql': 'select count(*) from stripe_cache where last_payment_status <> "succeeded" '
                   'and (coupon_percent_off is null or coupon_percent_off <> 100)'
        }
    }

    db = get_db()
    cur = db.cursor()

    for key in stats:
        cur.execute(stats[key]['sql'])
        stats[key]['count'] = cur.fetchall()[0][0]

    return stats


# Build the /admin view
def get_admin_view():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    stmt = """  
        SELECT 
            m.stripe_id,
            s.subscription_id,
            s.full_name,
            m.is_vetted,
            s.email,
            s.subscription_status,
            s.subscription_description,
            s.last_payment_status,
            s.discord_username,
            s.coupon,
            s.coupon_percent_off = 100 AS free_coupon
        FROM 
            members m
        JOIN
            stripe_cache s on s.stripe_id = m.stripe_id
        WHERE
            m.member_status = "ACTIVE"
        AND
            m.stripe_id = s.stripe_id
        ORDER BY
            s.subscription_description, m.full_name
    """
    cur.execute(stmt)
    members = cur.fetchall()
  
    ret_members = []

    for m in members:
        # NULL (no coupon) or 0 from MySQL
        m['free_coupon'] = bool(m['free_coupon'])
        m['has_rfid'] = member_has_authorized_rfid(m['stripe_id']) 
        ret_members.append(m)

    return ret_members


# Full names of the active, vetted members, for the Vetted Member List report
# Every badge type, in display order
def get_badges():
    cur = get_db().cursor(MySQLdb.cursors.DictCursor)
    cur.execute("select badge_id, name, description from badges order by sort_order, name")
    return cur.fetchall()


# The badges a member holds, in display order
def get_member_badges(stripe_id=None):
    cur = get_db().cursor(MySQLdb.cursors.DictCursor)
    cur.execute("""
        SELECT b.badge_id, b.name, mb.awarded_by, mb.awarded_on
        FROM member_badges mb
        JOIN badges b ON b.badge_id = mb.badge_id
        WHERE mb.stripe_id = %s
        ORDER BY b.sort_order, b.name
    """, (stripe_id,))
    return cur.fetchall()


# Make a member hold exactly these badges. Badges they keep retain their original
# awarded_on/awarded_by. Returns the names of the badges added and removed.
def set_member_badges(stripe_id=None, badge_ids=(), awarded_by=None):
    names = {b['badge_id']: b['name'] for b in get_badges()}
    held = {b['badge_id'] for b in get_member_badges(stripe_id)}
    wanted = set(badge_ids)
    added, removed = wanted - held, held - wanted

    db = get_db()
    cur = db.cursor()
    for badge_id in removed:
        cur.execute("delete from member_badges where stripe_id = %s and badge_id = %s", (stripe_id, badge_id))
    for badge_id in added:
        cur.execute("insert into member_badges (stripe_id, badge_id, awarded_by) values (%s, %s, %s)",
                    (stripe_id, badge_id, awarded_by))
    db.commit()
    return sorted(names[b] for b in added), sorted(names[b] for b in removed)


# Door visits by day of the week and hour, in shop time, for the Busiest days and
# hours report. A visit is one card swiping in during an hour, however many times it
# swiped, so someone popping in and out doesn't count as a crowd.
def get_busiest_times(days=90):
    db = get_db()
    cur = db.cursor()
    # created_on is a TIMESTAMP: read it as UTC whatever MySQL's time zone is, then
    # convert here, so hours are right across daylight saving and server settings
    cur.execute("select @@session.time_zone")
    session_time_zone = cur.fetchone()[0]
    cur.execute("set time_zone = '+00:00'")
    try:
        cur.execute("select created_on, rfid_token_hex from event_log where event_type = 'ACCESS_GRANT' "
                    "and created_on >= utc_timestamp() - interval %s day", (days,))
        rows = cur.fetchall()
    finally:
        cur.execute("set time_zone = %s", (session_time_zone,))

    visits = set()
    for created_on, rfid_token_hex in rows:
        local = created_on.replace(tzinfo=datetime.timezone.utc).astimezone(SHOP_TIMEZONE)
        visits.add((local.date(), local.hour, rfid_token_hex))

    # grid[weekday][hour], Monday first
    grid = [[0] * 24 for _ in range(7)]
    for date, hour, _ in visits:
        grid[date.weekday()][hour] += 1

    return {"days": days, "swipes": len(rows), "visits": len(visits),
            "members": len({token for _, _, token in visits}), "grid": grid}


# ---------------------------------------------------------------------------
# Admin activity log: who did what, for accountability between admins
# ---------------------------------------------------------------------------

# Write an entry for an admin's action. A failure here is logged but never stops
# the action itself, which has already been saved by the time this runs
def log_admin_action(action, stripe_id=None, rfid_token_hex=None, details=None, admin_email=None):
    try:
        db = get_db()
        cur = db.cursor()
        cur.execute('insert into admin_log (admin_email, action, stripe_id, rfid_token_hex, details) '
                    'values (%s,%s,%s,%s,%s)',
                    (admin_email or session.get('email'), action, stripe_id, rfid_token_hex, details))
        db.commit()
    except Exception:
        app.logger.exception("Couldn't write admin log entry %s for %s" % (action, stripe_id or rfid_token_hex))


# Member fields the Edit page saves. Contact details are logged as changed, without
# their values, so the log doesn't become a second copy of members' phone numbers
MEMBER_LOGGED_FIELDS = ('member_status', 'is_vetted', 'locker_num', 'led_color')
MEMBER_PRIVATE_FIELDS = ('mobile', 'emergency_contact_name', 'emergency_contact_mobile')


def get_member_editable_fields(stripe_id=None):
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    cur.execute('select %s from members where stripe_id = %%s' % ', '.join(MEMBER_LOGGED_FIELDS + MEMBER_PRIVATE_FIELDS),
                (stripe_id,))
    return cur.fetchone() or {}


# "is_vetted: NOT VETTED → VETTED; mobile changed" for what an edit changed, or None
def describe_member_changes(before, form):
    def norm(v):
        return '' if v is None else str(v)
    changes = []
    for field in MEMBER_LOGGED_FIELDS + MEMBER_PRIVATE_FIELDS:
        old, new = norm(before.get(field)), norm(form.get(field))
        if old == new:
            continue
        if field in MEMBER_PRIVATE_FIELDS:
            changes.append('%s changed' % field)
        else:
            changes.append('%s: %s → %s' % (field, old or '(blank)', new or '(blank)'))
    return '; '.join(changes) or None


def get_rfid_token_by_eb_id(eb_id=None):
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    cur.execute('select * from rfid_tokens where eb_id = %s', (eb_id,))
    return cur.fetchone()


# The most recent admin log entries, newest first, with the member's name
def get_admin_log(n=1000):
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    cur.execute('select l.log_id, l.created_on, l.admin_email, l.action, l.stripe_id, l.rfid_token_hex, '
                'l.details, m.full_name from admin_log l left join members m on m.stripe_id = l.stripe_id '
                'order by l.log_id desc limit %s', (n,))
    rows = cur.fetchall()
    for r in rows:
        r['created_on'] = str(r['created_on'])
    return rows


# Everyone holding each badge, for the badge report
def get_badge_holders():
    cur = get_db().cursor(MySQLdb.cursors.DictCursor)
    cur.execute("""
        SELECT
            b.badge_id,
            b.name AS badge_name,
            m.stripe_id,
            COALESCE(NULLIF(s.full_name, ''), m.full_name) AS full_name,
            COALESCE(NULLIF(s.email, ''), m.email) AS email,
            m.member_status,
            mb.awarded_by,
            mb.awarded_on
        FROM member_badges mb
        JOIN badges b ON b.badge_id = mb.badge_id
        JOIN members m ON m.stripe_id = mb.stripe_id
        LEFT JOIN stripe_cache s ON s.stripe_id = m.stripe_id
        ORDER BY b.sort_order, full_name
    """)
    return cur.fetchall()


def get_vetted_member_names():
    db = get_db()
    cur = db.cursor()
    stmt = """
        SELECT
            s.full_name
        FROM
            members m
        JOIN
            stripe_cache s on s.stripe_id = m.stripe_id
        WHERE
            m.member_status = "ACTIVE"
        AND
            m.is_vetted = "VETTED"
        ORDER BY
            s.full_name
    """
    cur.execute(stmt)
    return [row[0] for row in cur.fetchall()]


# Active, vetted members with no signed Vetted Membership Form on file
def get_vetted_members_without_form():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    stmt = """
        SELECT
            m.stripe_id,
            s.full_name,
            s.email
        FROM
            members m
        JOIN
            stripe_cache s on s.stripe_id = m.stripe_id
        WHERE
            m.member_status = "ACTIVE"
        AND
            m.is_vetted = "VETTED"
        AND
            m.vetting_doc IS NULL
        ORDER BY
            s.full_name
    """
    cur.execute(stmt)
    return cur.fetchall()


# Active members with no signed liability waiver. A waiver counts if it's in either table,
# since stripe_cache can have a new signature before the members refresh copies it over
def get_active_members_without_waiver():
    db = get_db()
    cur = db.cursor(MySQLdb.cursors.DictCursor)
    stmt = """
        SELECT
            m.stripe_id,
            COALESCE(NULLIF(s.full_name, ''), m.full_name) AS full_name,
            COALESCE(NULLIF(s.email, ''), m.email) AS email,
            COALESCE(NULLIF(s.discord_username, ''), m.discord_username) AS discord_username
        FROM
            members m
        JOIN
            stripe_cache s on s.stripe_id = m.stripe_id
        WHERE
            m.member_status = "ACTIVE"
        AND
            NULLIF(m.waiver_signed_at, '') IS NULL
        AND
            NULLIF(s.waiver_signed_at, '') IS NULL
        ORDER BY
            full_name
    """
    cur.execute(stmt)
    return cur.fetchall()


# Build the Vetted Member List report as a PDF
def build_vetted_member_list_pdf(names, generated_on):

    # The built-in PDF fonts only cover Latin-1, anything else prints as "?"
    def txt(value):
        return str(value if value is not None else '').encode('latin-1', 'replace').decode('latin-1')

    class ReportPDF(FPDF):
        def header(self):
            self.set_font('Helvetica', 'B', 14)
            self.cell(0, 8, 'SYN Shop Vetted Member List', new_x='LMARGIN', new_y='NEXT')
            self.set_font('Helvetica', '', 9)
            self.cell(0, 5, 'Generated %s - %d vetted members' % (generated_on.strftime('%Y-%m-%d %H:%M'), len(names)),
                      new_x='LMARGIN', new_y='NEXT')
            self.ln(3)

        def footer(self):
            self.set_y(-12)
            self.set_font('Helvetica', '', 8)
            self.cell(0, 8, 'Page %d of {nb}' % (self.page_no(),), align='C')

    pdf = ReportPDF(orientation='portrait', format='letter')
    pdf.set_title('SYN Shop Vetted Member List')
    pdf.set_margins(15, 12, 15)
    pdf.set_auto_page_break(True, margin=14)
    pdf.add_page()
    pdf.set_font('Helvetica', '', 10)

    heading = FontFace(emphasis='BOLD', color=255, fill_color=(44, 62, 80))
    with pdf.table(headings_style=heading, cell_fill_color=(240, 243, 244), cell_fill_mode='ROWS',
                   line_height=6, text_align='LEFT') as table:
        table.row(('Full Name',))
        for name in names:
            table.row((txt(name),))

    return bytes(pdf.output())


# JSON encoding for API responses. Dates are sent the way the Jinja templates
# printed them ("2026-11-25 16:27:00"), not Flask's default RFC 822 format.
class IdentityJSONProvider(DefaultJSONProvider):
    @staticmethod
    def default(o):
        if isinstance(o, datetime.datetime):
            return str(o)
        if isinstance(o, datetime.date):
            return o.isoformat()
        if isinstance(o, datetime.timedelta):
            return str(o)
        if isinstance(o, decimal.Decimal):
            return int(o) if o == o.to_integral_value() else float(o)
        if isinstance(o, (bytes, bytearray)):
            return None
        return DefaultJSONProvider.default(o)


app.json = IdentityJSONProvider(app)


def is_logged_in():
    return session.get('logged_in') is True


def api_error(message, status):
    return jsonify({"error": message}), status


# Decorator for Required Auth on file downloads (photos, PDFs)
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if not is_logged_in():
            return redirect(url_for("show_index"))
        return f(*args, **kwargs)

    return decorated_function


# Decorator for Required Auth on the JSON API. The React app sends people
# back to the landing page when it gets a 401.
def api_login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if not is_logged_in():
            return api_error("Not logged in", 401)
        return f(*args, **kwargs)

    return decorated_function


# Cross-site forms can't set custom headers, so requiring one on every API
# write stops another site from posting to the API with an admin's cookie
@app.before_request
def require_api_write_header():
    if request.path.startswith('/api/') and request.method not in ('GET', 'HEAD', 'OPTIONS'):
        if request.headers.get('X-Requested-With') != 'ShopIdentifyer':
            return api_error("Missing X-Requested-With header", 403)


def stats_counts():
    return {k: v['count'] for k, v in get_public_stats().items()}


# ---------------------------------------------------------------------------
# React app (frontend/, built into identity/spa by `npm run build`)
# ---------------------------------------------------------------------------

SPA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spa')


def serve_spa():
    if not os.path.exists(os.path.join(SPA_DIR, 'index.html')):
        return ("The frontend hasn't been built. Run `npm ci && npm run build` in the frontend/ folder.",
                503, {'Content-Type': 'text/plain'})
    response = send_from_directory(SPA_DIR, 'index.html')
    # index.html names the current hashed bundles, so it must never be cached
    response.headers['Cache-Control'] = 'no-cache'
    return response


@app.route('/assets/<path:filename>')
def spa_assets(filename):
    # Bundle file names contain a content hash, so they can be cached forever
    response = send_from_directory(os.path.join(SPA_DIR, 'assets'), filename)
    response.headers['Cache-Control'] = 'public, max-age=31536000, immutable'
    return response


# Pages handled by the React router. The URLs are the ones the Jinja app used,
# so bookmarks keep working.
SPA_ADMIN_PAGES = (
    '/admin',
    '/admin/onboard',
    '/admin/offboard',
    '/admin/reactivate',
    '/admin/dooraccess',
    '/admin/dooraccess/assign',
    '/admin/dooraccess/newtoken',
    '/admin/dooraccess/newtokens',
    '/admin/dooraccess/tokenattributes/edit',
    '/admin/eventlog',
    '/admin/reports',
    '/admin/reports/missing-vetted-membership-form',
    '/admin/reports/missing-liability-waiver',
    '/admin/reports/badges',
    '/admin/reports/admin-activity',
    '/admin/reports/busiest-times',
    '/member/new/<stripe_id>',
    '/member/<stripe_id>',
    '/member/<stripe_id>/edit',
)


def show_spa_admin_page(**kwargs):
    if not is_logged_in():
        return redirect(url_for("show_index"))
    return serve_spa()


for rule in SPA_ADMIN_PAGES:
    app.add_url_rule(rule, endpoint='spa:' + rule, view_func=show_spa_admin_page, methods=['GET'])


# The User guide is public, so people can read it before they log in
@app.route('/help')
def show_help():
    return serve_spa()


# Where the User guide used to be
@app.route('/admin/help')
def redirect_admin_help():
    return redirect('/help', code=301)


# Landing Page
@app.route('/')
def show_index():
    if is_logged_in():
        return redirect('/admin')
    return serve_spa()


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

@app.route("/callback", methods=["GET", "POST"])
def auth0_callback():
    try:
        token = oauth.auth0.authorize_access_token()
        session["user"] = token
        email = token['userinfo']['email']

        if is_admin(email):
            app.logger.info(f'CB - {email} is classified as an admin, redirecting to /admin...')
            session['logged_in'] = True
            session['email'] = email
            log_admin_action('login', admin_email=email)
            return redirect('/admin')
        else:
            app.logger.info(f'CB - {email} IS NOT classified as an admin, redirecting to /...')
            session['logged_in'] = False
            return redirect(url_for("show_index"))

    except OAuthError as e:
        app.logger.info(e)
        return redirect(url_for("show_index"))


@app.route('/login', methods=['GET', 'POST'])
def show_login():
    redirect_uri=url_for("auth0_callback", _external=True)
    return oauth.auth0.authorize_redirect(redirect_uri)


@app.route('/logout')
def show_logout():
    session.pop('logged_in', False)
    session.pop('email', False)
    return redirect(url_for('show_index'))


@app.route('/api/session')
def api_session():
    return jsonify({"logged_in": is_logged_in(), "email": session.get('email') if is_logged_in() else None})


# ---------------------------------------------------------------------------
# Public endpoints
# ---------------------------------------------------------------------------

# API for public stats, JSON
@app.route('/api/public_stats')
def api_public_stats():
    return jsonify({**stats_counts(), 'discord_events': get_discord_scheduled_events()})


# Door Access Event Webhook
@app.route('/logevent', methods=['POST'])
def show_event_log():
    insert_log_event(request)
    return jsonify({"status": 200})


# ---------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------

# Get member's signed Vetted Membership PDF
@app.route('/member/<stripe_id>/files/Vetted_Membership_Form.pdf')
@login_required
def show_member_vetting_doc(stripe_id):
    db = get_db()
    cur = db.cursor()
    cur.execute("select vetting_doc from members where stripe_id = %s", (stripe_id,))
    row = cur.fetchone()
    if row is None or row[0] is None:
        return "No vetting document on file for this member.", 404

    response = make_response(row[0])
    response.headers['Content-Type'] = 'application/pdf'
    response.headers['Content-Disposition'] = 'inline; filename="Vetted_Membership_Form-%s.pdf"' % (stripe_id,)
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


# Get member badge photo
@app.route('/member/<stripe_id>/files/photo.jpg')
@login_required
def show_member_photo(stripe_id):
    try:
        db = get_db()
        cur = db.cursor()
        cur.execute("select badge_photo from members where stripe_id = %s", (stripe_id,))
        photo = cur.fetchone()[0]
        response = make_response(photo)
        response.headers['Content-Description'] = 'Badge Photo'
        response.headers['Content-Type'] = 'image/jpeg'
        response.headers['Content-Disposition'] = 'inline'
    except Exception as e:
        with open("./identity/static/images/syn_shop_badge_logo.png", mode='rb') as file:
            photo = file.read()
            response = make_response(photo)
            response.headers['Content-Description'] = 'Badge Photo'
            response.headers['Content-Type'] = 'image/jpeg'
            response.headers['Content-Disposition'] = 'inline'

    return response


@app.route('/admin/reports/vetted-member-list.pdf', methods=['GET'])
@login_required
def show_report_vetted_member_list_pdf():
    now = datetime.datetime.now()
    pdf = build_vetted_member_list_pdf(get_vetted_member_names(), now)
    app.logger.info("User %s exported the vetted member list report" % (session['email'],))

    # inline, so the PDF opens in the browser tab instead of downloading
    response = make_response(pdf)
    response.headers['Content-Type'] = 'application/pdf'
    response.headers['Content-Disposition'] = 'inline; filename="synshop-vetted-member-list-%s.pdf"' % (now.strftime('%Y-%m-%d'),)
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


# ---------------------------------------------------------------------------
# Admin JSON API
# ---------------------------------------------------------------------------

@app.route('/api/admin')
@api_login_required
def api_admin():
    return jsonify({"members": get_admin_view(), "events": get_event_log(n=20), "stats": stats_counts()})


@app.route('/api/onboard')
@api_login_required
def api_onboard():
    return jsonify({"members": get_members_to_onboard(), "stats": stats_counts(),
                    "stripe_cache_rebuild": get_kv_item('stripe_cache_rebuild')})


# Onboarding process - this attempts to pre-populate some fields
# when setting up a new user.
@app.route('/api/members/new/<stripe_id>', methods=['GET'])
@api_login_required
def api_new_member(stripe_id):
    try:
        member = get_new_member(stripe_id)
    except IndexError:
        return api_error("No Stripe customer %s is waiting to be onboarded." % (stripe_id,), 404)
    app.logger.info("User %s is onboarding member %s" % (session['email'], stripe_id))
    return jsonify(member)


@app.route('/api/members/new/<stripe_id>', methods=['POST'])
@api_login_required
def api_onboard_new_member(stripe_id):
    insert_new_member(stripe_id, request)
    app.logger.info("User %s successfully on-boarded member %s" % (session['email'], stripe_id))
    log_admin_action('onboard', stripe_id=stripe_id, details=request.form.get('is_vetted', 'NOT VETTED'))
    return jsonify({"ok": True})


# Member details, plus door swipes when they have RFID tokens
@app.route('/api/members/<stripe_id>', methods=['GET'])
@api_login_required
def api_member(stripe_id):
    try:
        member = get_member(stripe_id)
    except IndexError:
        return api_error("No member %s in the system." % (stripe_id,), 404)
    swipes = get_member_swipe_history(stripe_id) if member['rfid_tokens'] else None
    return jsonify({"member": member, "swipes": swipes, "readonly": member_is_read_only(stripe_id),
                    "all_badges": get_badges()})


# Edit member details (multipart form, since it can carry the vetting document)
@app.route('/api/members/<stripe_id>', methods=['POST'])
@api_login_required
def api_edit_member(stripe_id):
    if member_is_read_only(stripe_id):
        app.logger.info("User %s was refused editing read-only member %s" % (session['email'], stripe_id))
        return api_error("This member has no Stripe subscription and can't be edited until they resubscribe.", 403)

    # update_member() saves the stripe_id in the form, so it must be the member checked above
    if request.form.get('stripe_id') != stripe_id:
        return api_error("Member ID in the form doesn't match the URL.", 400)

    # No file chosen leaves the stored vetting document as is
    vetting_doc = request.files.get('vetting_doc')
    pdf = vetting_doc.read() if vetting_doc and vetting_doc.filename else None
    if pdf is not None and not pdf.startswith(b'%PDF-'):
        return api_error("The vetting document must be a PDF.", 400)

    # Comma-separated badge IDs; a form without the field leaves the member's badges as they are
    badge_ids = None
    if 'badge_ids' in request.form:
        known = {b['badge_id'] for b in get_badges()}
        try:
            badge_ids = {int(b) for b in request.form['badge_ids'].split(',') if b.strip()}
        except ValueError:
            return api_error("Badge IDs must be numbers.", 400)
        if not badge_ids <= known:
            return api_error("Unknown badge ID(s): %s" % (sorted(badge_ids - known),), 400)

    before = get_member_editable_fields(stripe_id)
    update_member(request)
    changes = describe_member_changes(before, request.form)
    if changes:
        log_admin_action('edit_member', stripe_id=stripe_id, details=changes)
    if badge_ids is not None:
        added, removed = set_member_badges(stripe_id, badge_ids, session['email'])
        if added or removed:
            app.logger.info("User %s changed badges for member %s, added: %s, removed: %s" % (
                session['email'], stripe_id, added, removed))
            names = {b['badge_id']: b['name'] for b in get_badges()}
            log_admin_action('change_badges', stripe_id=stripe_id, details='; '.join(
                ['added %s' % names[b] for b in sorted(added)] + ['removed %s' % names[b] for b in sorted(removed)]))
    if pdf is not None:
        update_member_vetting_doc(stripe_id, pdf)
        app.logger.info("User %s attached a vetting document to member %s" % (session['email'], stripe_id))
        log_admin_action('attach_vetting_doc', stripe_id=stripe_id)
    app.logger.info("User %s updated member %s" % (session['email'], stripe_id))
    return jsonify({"ok": True})


@app.route('/api/dooraccess', methods=['GET'])
@api_login_required
def api_door_access():
    return jsonify({"unassigned": get_unassigned_rfid_tokens(), "assigned": get_assigned_rfid_tokens()})


@app.route('/api/dooraccess/assignable-members', methods=['GET'])
@api_login_required
def api_door_access_assignable_members():
    return jsonify(get_members_for_rfid_association())


@app.route('/api/dooraccess/assign', methods=['POST'])
@api_login_required
def api_door_access_assign():
    assign_rfid_token(eb_id=request.form.get('eb_id'), stripe_id=request.form.get('stripe_id'))
    token = get_rfid_token_by_eb_id(request.form.get('eb_id')) or {}
    log_admin_action('assign_token', stripe_id=request.form.get('stripe_id'),
                     rfid_token_hex=token.get('rfid_token_hex'), details='EB ID %s' % request.form.get('eb_id'))
    return jsonify({"ok": True})


@app.route('/api/dooraccess/tokens', methods=['POST'])
@api_login_required
def api_door_access_new_token():
    token, error = parse_rfid_token(request.form.get('eb_id', ''), request.form.get('rfid_token_hex', ''))
    errors = [error] if error else insert_new_rfid_token_records(
        [token], request.form.get('rfid_token_comment', 'PRIMARY'))
    if errors:
        return jsonify({"error": "The token was not added.", "errors": errors}), 400
    log_admin_action('add_token', rfid_token_hex=token[1], details='EB ID %s' % token[0])
    return jsonify({"ok": True})


# Add many tokens from pasted rows, or none of them if any row is invalid
@app.route('/api/dooraccess/tokens/bulk', methods=['POST'])
@api_login_required
def api_door_access_bulk_new_tokens():
    tokens, errors = parse_bulk_rfid_tokens(request.form.get('tokens', ''))
    if not errors:
        errors = insert_new_rfid_token_records(tokens, request.form.get('rfid_token_comment', 'PRIMARY'))
    if errors:
        return jsonify({"error": "No tokens were added. Fix these and save again.", "errors": errors}), 400

    app.logger.info("User %s bulk added %d RFID tokens: %s" % (
        session['email'], len(tokens), ", ".join("%d=%s" % t for t in tokens)))
    log_admin_action('bulk_add_tokens', details='%d tokens: %s' % (len(tokens), ", ".join("%d=%s" % t for t in tokens)))
    return jsonify({"ok": True, "count": len(tokens)})


@app.route('/api/dooraccess/tokens/<rfid_token_hex>', methods=['GET'])
@api_login_required
def api_door_access_token(rfid_token_hex):
    token = get_rfid_token_attributes(rfid_token_hex)
    if token is None:
        return api_error("No RFID token %s in the system." % (rfid_token_hex,), 404)
    return jsonify(token)


@app.route('/api/dooraccess/tokens/<rfid_token_hex>', methods=['POST'])
@api_login_required
def api_door_access_token_update(rfid_token_hex):
    # update_rfid_token_attributes() reads the token from the form, so it must be this one
    if request.form.get('rfid_token_hex') != rfid_token_hex:
        return api_error("RFID token in the form doesn't match the URL.", 400)
    before = get_rfid_token_attributes(rfid_token_hex) or {}
    update_rfid_token_attributes(request)
    after = get_rfid_token_attributes(rfid_token_hex) or {}
    changes = ['%s: %s → %s' % (f, before.get(f), after.get(f))
               for f in ('eb_status', 'status', 'eb_id', 'rfid_token_comment') if before.get(f) != after.get(f)]
    if changes:
        log_admin_action('update_token', stripe_id=after.get('stripe_id'), rfid_token_hex=rfid_token_hex,
                         details='; '.join(changes))
    return jsonify({"ok": True})


@app.route('/api/dooraccess/unassign', methods=['POST'])
@api_login_required
def api_door_access_unassign():
    token = get_rfid_token_by_eb_id(request.form['eb_id']) or {}
    unassign_rfid_token(request.form['eb_id'])
    log_admin_action('transfer_token', stripe_id=token.get('stripe_id'), rfid_token_hex=token.get('rfid_token_hex'),
                     details='Returned to the unassigned pool (EB ID %s)' % request.form['eb_id'])
    return jsonify({"ok": True})


@app.route('/api/eventlog', methods=['GET'])
@api_login_required
def api_event_log():
    return jsonify({"entries": get_event_log(n=1000), "top_logins": get_top_logins(),
                    "year": datetime.date.today().year})


@app.route('/api/reports/missing-vetted-membership-form', methods=['GET'])
@api_login_required
def api_report_missing_vetted_membership_form():
    return jsonify(get_vetted_members_without_form())


@app.route('/api/reports/missing-liability-waiver', methods=['GET'])
@api_login_required
def api_report_missing_liability_waiver():
    return jsonify(get_active_members_without_waiver())


@app.route('/api/reports/badges', methods=['GET'])
@api_login_required
def api_report_badges():
    return jsonify({"badges": get_badges(), "holders": get_badge_holders()})


BUSIEST_TIMES_RANGES = (30, 90, 365)


@app.route('/api/reports/busiest-times', methods=['GET'])
@api_login_required
def api_report_busiest_times():
    days = request.args.get('days', 90, type=int)
    if days not in BUSIEST_TIMES_RANGES:
        return api_error("days must be one of %s" % (BUSIEST_TIMES_RANGES,), 400)
    return jsonify(get_busiest_times(days))


@app.route('/api/reports/admin-activity', methods=['GET'])
@api_login_required
def api_report_admin_activity():
    return jsonify(get_admin_log())


@app.route('/api/reactivate', methods=['GET'])
@api_login_required
def api_reactivate():
    return jsonify(get_inactive_members())


@app.route('/api/offboard', methods=['GET'])
@api_login_required
def api_offboard():
    return jsonify({"members": get_members_to_offboard(),
                    "stripe_cache_rebuild": get_kv_item('stripe_cache_rebuild')})


@app.route('/api/offboard/<stripe_id>', methods=['POST'])
@api_login_required
def api_offboard_member(stripe_id):
    member = next((m for m in get_members_to_offboard() if m['stripe_id'] == stripe_id), None)

    # Only offboard members on the list, never someone with a current subscription
    if member is None:
        return api_error("That member can't be offboarded: they have a Stripe subscription or "
                         "nothing left to revoke.", 409)

    if member['rfid_tokens'] and request.form.get('controller_confirmed') != 'yes':
        return api_error("Confirm that %s's card(s) have been removed from the door controller "
                         "before offboarding." % (member['full_name'],), 400)

    if member['has_vcarve'] and request.form.get('vcarve_confirmed') != 'yes':
        return api_error("Confirm that %s has been removed from the VCarve Pro member list "
                         "before offboarding." % (member['full_name'],), 400)

    results = offboard_member(stripe_id)
    needs_attention = [step for step, ok, detail in results if not ok]
    log_admin_action('offboard', stripe_id=stripe_id,
                     details='Needs attention: ' + '; '.join(needs_attention) if needs_attention else 'All steps done')
    return jsonify({"member": member,
                    "results": [{"step": step, "ok": ok, "detail": detail} for step, ok, detail in results]})
