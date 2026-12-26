#!/usr/bin/env python3
"""
Compare the old and new Stripe cache fetch against live Stripe, read-only.

Runs the Stripe cache code from git (OLD_REF) and the code in your working tree
side by side, and reports every member whose cached fields come out differently,
plus how many Stripe requests each made. It only lists and retrieves: nothing in
Stripe or the database is changed, and the database isn't touched at all.

It doesn't import the app (importing identity starts Flask, the database and the
scheduler). It loads config.py and the crypto helper by path and asks for the
ENCRYPTION_KEY, which is never printed or saved.

Usage, from the repository root:

    ../ShopIdentifyer/venv/bin/python utils/compare_stripe_fetch.py \
        --config ../ShopIdentifyer/identity/config.py

Writes the full comparison to ~/stripe_fetch_comparison.json (it has member names
and emails, so delete it when you're done).
"""

import argparse
import collections
import getpass
import importlib.util
import json
import logging
import os
import re
import subprocess
import sys
import time
import types

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# The last commit with the old fetch code (before the expand rewrite)
OLD_REF = '3bd34ad6'

# Realtime lookups (the per-swipe door check) to compare, old vs new
REALTIME_SAMPLE = 15


def load_by_path(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_from_source(name, source, filename):
    module = types.ModuleType(name)
    module.__file__ = filename
    exec(compile(source, filename, 'exec'), module.__dict__)
    return module


def count_requests(stripe):
    # Counts every request the stripe library sends, by method and path
    counter = collections.Counter()
    requestor = stripe.api_requestor.APIRequestor
    original = requestor.request

    def counted(self, method, url, *args, **kwargs):
        counter[(method.upper(), url.split('?')[0])] += 1
        return original(self, method, url, *args, **kwargs)

    requestor.request = counted
    return counter


def by_endpoint(counter):
    # "GET /v1/customers/cus_123" counted as "GET /v1/customers/{id}"
    grouped = collections.Counter()
    for (method, url), n in counter.items():
        path = '/'.join('{id}' if re.match(r'^(cus|sub|prod|pi|in|price)_', p) else p for p in url.split('/'))
        grouped['%s %s' % (method, path)] += n
    return dict(grouped)


def run(label, fetch, counter):
    counter.clear()
    started = time.time()
    rows = fetch()
    elapsed = time.time() - started
    requests = sum(counter.values())
    print('  %-4s %4d members, %5d requests, %6.1fs' % (label, len(rows), requests, elapsed))
    return {r['stripe_id']: r for r in rows}, requests, elapsed, by_endpoint(counter)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--config', required=True, help='path to the config.py with the live ENCRYPTED_STRIPE_TOKEN')
    # Outside the repository, so the member details in it can't be committed by accident
    parser.add_argument('--out', default=os.path.expanduser('~/stripe_fetch_comparison.json'))
    args = parser.parse_args()

    config = load_by_path('shopid_config', os.path.abspath(args.config))
    crypto = load_by_path('shopid_crypto', os.path.join(REPO, 'identity', 'crypto', 'CryptoUtil.py'))
    key = getpass.getpass('ENCRYPTION_KEY: ')
    token = crypto.decrypt(config.ENCRYPTED_STRIPE_TOKEN, key)
    del key
    if not token.startswith(('sk_', 'rk_')):
        sys.exit("That key didn't decrypt the Stripe token. Check the ENCRYPTION_KEY and --config.")

    # A stand-in for the Flask app: the Stripe module only reads app.config and app.logger
    logging.basicConfig(level=logging.WARNING, format='  note: %(message)s')
    fake_identity = types.ModuleType('identity')
    fake_identity.app = types.SimpleNamespace(
        config={'STRIPE_TOKEN': token, 'STRIPE_VERSION': config.STRIPE_VERSION}, logger=logging.getLogger('stripe-compare'))
    sys.modules['identity'] = fake_identity

    old_source = subprocess.run(['git', '-C', REPO, 'show', '%s:identity/stripe/__init__.py' % OLD_REF],
                                check=True, capture_output=True, text=True).stdout
    old = load_from_source('stripe_old', old_source, 'identity/stripe/__init__.py@' + OLD_REF)
    new = load_by_path('stripe_new', os.path.join(REPO, 'identity', 'stripe', '__init__.py'))

    import stripe
    counter = count_requests(stripe)

    print('Stripe API version %s. Fetching every subscription twice (old, then new)...' % config.STRIPE_VERSION)
    old_rows, old_requests, old_time, old_by_endpoint = run('old', old.get_stripe_customers, counter)
    new_rows, new_requests, new_time, new_by_endpoint = run('new', new.get_stripe_customers, counter)

    # Field-by-field differences
    differences = collections.defaultdict(list)
    for stripe_id in sorted(set(old_rows) & set(new_rows)):
        o, n = old_rows[stripe_id], new_rows[stripe_id]
        for field in sorted(set(o) | set(n)):
            if o.get(field) != n.get(field):
                differences[field].append({'stripe_id': stripe_id, 'full_name': o.get('stripe_full_name'),
                                           'old': o.get(field), 'new': n.get(field)})
    only_old = sorted(set(old_rows) - set(new_rows))
    only_new = sorted(set(new_rows) - set(old_rows))

    # Payment status changes, summarized: these decide the Payment issue count and flag
    payment_changes = collections.Counter(
        (d['old'], d['new']) for d in differences.get('stripe_last_payment_status', []))

    # The per-swipe door check: realtime lookup and good standing, old vs new, on a sample
    sample = [r['stripe_subscription_id'] for r in list(new_rows.values())[:REALTIME_SAMPLE]]
    print('Comparing the realtime door check on %d subscriptions...' % len(sample))
    counter.clear()
    realtime = []
    for sub_id in sample:
        before = sum(counter.values())
        old_info, old_ok = old.get_realtime_stripe_info(sub_id), old.member_is_in_good_standing(sub_id)
        mid = sum(counter.values())
        new_info, new_ok = new.get_realtime_stripe_info(sub_id), new.member_is_in_good_standing(sub_id)
        after = sum(counter.values())
        realtime.append({
            'subscription_id': sub_id, 'full_name': new_info['stripe_full_name'],
            'old_requests': (mid - before) // 2, 'new_requests': (after - mid) // 2,
            'good_standing': {'old': old_ok, 'new': new_ok},
            'fields_differing': sorted(f for f in set(old_info) | set(new_info) if old_info.get(f) != new_info.get(f)),
        })

    print()
    print('Members: %d old, %d new' % (len(old_rows), len(new_rows)))
    if only_old or only_new:
        print('  Only in old: %s' % (only_old or 'none'))
        print('  Only in new: %s' % (only_new or 'none'))
    print('Requests per rebuild: %d old -> %d new' % (old_requests, new_requests))
    print()
    if not differences:
        print('No field differs for any member.')
    for field, rows in sorted(differences.items()):
        print('%-34s %4d member(s) differ' % (field, len(rows)))
        for d in rows[:5]:
            print('    %-28s %r -> %r' % ((d['full_name'] or d['stripe_id'])[:28], d['old'], d['new']))
        if len(rows) > 5:
            print('    ... %d more in %s' % (len(rows) - 5, args.out))
    if payment_changes:
        print()
        print('Last payment status changes (old -> new: members):')
        for (o, n), count in payment_changes.most_common():
            print('    %r -> %r: %d' % (o, n, count))
    print()
    standing_changed = [r for r in realtime if r['good_standing']['old'] != r['good_standing']['new']]
    print('Door check sample: %d of %d changed good standing; requests per lookup %s old -> %s new' % (
        len(standing_changed), len(realtime),
        sorted({r['old_requests'] for r in realtime}), sorted({r['new_requests'] for r in realtime})))
    for r in standing_changed:
        print('    %s: %s -> %s' % (r['full_name'], r['good_standing']['old'], r['good_standing']['new']))

    with open(args.out, 'w') as f:
        json.dump({
            'old_ref': OLD_REF,
            'members': {'old': len(old_rows), 'new': len(new_rows), 'only_old': only_old, 'only_new': only_new},
            'requests': {'old': old_requests, 'new': new_requests,
                         'old_by_endpoint': old_by_endpoint, 'new_by_endpoint': new_by_endpoint},
            'seconds': {'old': round(old_time, 1), 'new': round(new_time, 1)},
            'differences': differences,
            'payment_status_changes': [{'old': o, 'new': n, 'members': c} for (o, n), c in payment_changes.items()],
            'realtime_sample': realtime,
        }, f, indent=2, default=str)
    print()
    print('Full results in %s (has member names and emails: delete it when done).' % args.out)


if __name__ == '__main__':
    main()
