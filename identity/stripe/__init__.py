import stripe, time
from identity import app

PAYMENT_SUCCEEDED = "succeeded"
ACTIVE_SUBSCRIPTION = "active"
FREE_MEMBERSHIP = "Free Membership"

# Liability waiver details the signup flow writes to the Stripe customer's metadata.
# Stored under the same names in stripe_cache and members
WAIVER_FIELDS = (
    "waiver_auth0_sub",
    "waiver_dob",
    "waiver_esign_consent",
    "waiver_sha256",
    "waiver_signed_at",
    "waiver_signed_ip",
    "waiver_signed_name",
    "waiver_user_agent",
    "waiver_version",
)

stripe.api_version = app.config['STRIPE_VERSION']
stripe.api_key = app.config['STRIPE_TOKEN']

def m_inspect_user(email=None):

    c = stripe.Customer.search(query='email: "' + email + '"', limit=1)['data'][0]
    print(c)


def effective_coupon(subscription, customer):
    # Members' coupons are set up in two ways: on the customer, which applies to all
    # their subscriptions, or on the subscription itself. When both are set, Stripe
    # bills the subscription with its own coupon, so that's the one that counts.
    for discount in (subscription.get("discount"), customer.get("discount")):
        if discount:
            return discount["coupon"]
    return None


# Expanded on every subscription fetch, so one request carries everything the cache
# needs: no per-member requests for the customer or their last payment
SUBSCRIPTION_EXPAND = ["customer", "latest_invoice.payment_intent"]


def last_payment_status(subscription):
    # The status of the payment for the member's latest invoice, e.g. "succeeded" or
    # "requires_payment_method". Payments that aren't membership invoices (donations,
    # merch) don't count. An invoice paid without a card payment ($0 with a 100% off
    # coupon, or covered by credit) counts as succeeded.
    invoice = subscription.get("latest_invoice")
    if not invoice or isinstance(invoice, str):
        return None
    payment_intent = invoice.get("payment_intent")
    if payment_intent and not isinstance(payment_intent, str):
        return payment_intent.status
    if invoice.get("status") == "paid":
        return PAYMENT_SUCCEEDED
    return None


def plan_description(subscription, product_names):
    # Prices without a nickname fall back to the product name, then the price id
    names = []
    for item in subscription["items"]["data"]:
        plan = item.plan
        product = plan.product
        product_id = product if isinstance(product, str) else product.id
        names.append(plan.nickname or product_names.get(product_id) or plan.id)
    return " + ".join(names)


def get_customer_attributes(subscription, product_names):

    # User Model
    user = {
        "stripe_id": None,
        "stripe_created_on": None,
        "stripe_email": None,
        "stripe_full_name": None,
        "stripe_last_payment_status": None,
        "stripe_subscription_id": None,
        "stripe_subscription_description": None,
        "stripe_subscription_status": None,
        "stripe_subscription_created_on": None,
        "stripe_discord_username": None,
        "stripe_coupon_description": None,
        "stripe_coupon_percent_off": None
    }

    # Expanded by SUBSCRIPTION_EXPAND
    customer = subscription.customer

    user["stripe_id"] = customer.id
    user["stripe_email"] = customer.email.lower()
    user["stripe_created_on"] = customer.created
    user["stripe_full_name"] = customer.name
    user["stripe_subscription_status"] = subscription.status
    user["stripe_subscription_created_on"] = subscription.created
    user["stripe_subscription_id"] = subscription.id
    
    metadata = customer["metadata"] or {}
    user["stripe_discord_username"] = metadata.get("discord_id", "")

    for field in WAIVER_FIELDS:
        user[field] = metadata.get(field)

    coupon = effective_coupon(subscription, customer)
    if coupon:
        # Coupons don't need a name; fall back to the id
        user["stripe_coupon_description"] = coupon.get("name") or coupon["id"]
        # 100 means the coupon makes the membership free
        user["stripe_coupon_percent_off"] = coupon.get("percent_off")

    user["stripe_last_payment_status"] = last_payment_status(subscription)
    user["stripe_subscription_description"] = plan_description(subscription, product_names)

    return user


def get_product_names():
    # Product names by id, for prices without a nickname. Expanding the product on the
    # subscription list would go past Stripe's four-level expand limit
    # (data.items.data.price.product), so they're fetched once here instead
    return {p.id: p.name for p in stripe.Product.list(limit=100).auto_paging_iter()}

# When a customer has more than one subscription, the cache keeps the one with the
# best status (earliest in this list), then the most recently created
SUBSCRIPTION_STATUS_PREFERENCE = ("active", "trialing", "past_due", "unpaid", "incomplete", "paused")

def _subscription_rank(subscription):
    status = subscription.status
    status_rank = SUBSCRIPTION_STATUS_PREFERENCE.index(status) \
        if status in SUBSCRIPTION_STATUS_PREFERENCE else len(SUBSCRIPTION_STATUS_PREFERENCE)
    return (status_rank, -subscription.created)

def get_stripe_customers():

    # stripe_cache holds one row per customer, so pick one subscription for each
    by_customer = {}
    # 100 per page (the most Stripe allows), each with its customer and latest invoice
    # expanded, so a rebuild takes a few requests rather than several per member
    subscriptions = stripe.Subscription.list(limit=100, expand=["data." + e for e in SUBSCRIPTION_EXPAND])
    for subscription in subscriptions.auto_paging_iter():
        customer_id = subscription.customer.id
        current = by_customer.get(customer_id)
        if current is None:
            by_customer[customer_id] = subscription
            continue

        keep, drop = sorted((current, subscription), key=_subscription_rank)
        app.logger.warning("customer %s has more than one subscription, keeping %s (%s) over %s (%s)",
                           customer_id, keep.id, keep.status, drop.id, drop.status)
        by_customer[customer_id] = keep

    product_names = get_product_names()
    return [get_customer_attributes(s, product_names) for s in by_customer.values()]

def get_realtime_stripe_info(subscription_id=None):
    
    # A single subscription can expand the product too (items.data.plan.product is four
    # levels), so this is one request, with no product lookup
    subscription = stripe.Subscription.retrieve(
        subscription_id, expand=SUBSCRIPTION_EXPAND + ["items.data.plan.product"])
    product_names = {item.plan.product.id: item.plan.product.name for item in subscription["items"]["data"]}

    return get_customer_attributes(subscription, product_names)

def member_is_in_good_standing(subscription_id=None):

    member_stripe_info = get_realtime_stripe_info(subscription_id)
    payment_status = member_stripe_info['stripe_last_payment_status']
    subscription_status = member_stripe_info['stripe_subscription_status']
    stripe_subscription_description = member_stripe_info['stripe_subscription_description']

    if stripe_subscription_description == FREE_MEMBERSHIP:
        return True

    # A 100% off coupon means nothing is charged, so there's no payment to have failed
    if member_stripe_info['stripe_coupon_percent_off'] == 100 and subscription_status == ACTIVE_SUBSCRIPTION:
        return True
    
    if payment_status == PAYMENT_SUCCEEDED and subscription_status == ACTIVE_SUBSCRIPTION:
        return True
    else:
        return False
