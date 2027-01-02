# Finance handbook

Audience: Staff

Prices, payments, refunds, payouts and the weekly check.

![The payments page](../../assets/screenshots/test-fixtures/payments/finance.jpg)
*Test environment. The people, plans and plays shown are synthetic, and the music and payment services are stand-ins.*

## Who can do what

| Role | Can |
|---|---|
| Finance Viewer | See payments and export them |
| Finance Manager | Also refund, pay artists, set prices and close alerts |
| Super Administrator | Everything |

Nobody else can see a payment, other administrators included. Every refund, payout, export and look at payout details is written to the audit log.

## Set a price

1. Open **Plans and prices** and choose **New**.
2. Set the title, currency, price and period, and which ways to pay are allowed.
3. Set the status to **Available**.

There are no built-in prices. Changing a price never changes what someone already paid. Members who renew by themselves are asked before they pay a new price.

## Refund

1. Find the payment and choose **Refund**. Enter the amount and the reason.
2. Card, Airtel Money and PayPal refunds go to the provider at once.
3. **M-Pesa:** send the money in the M-Pesa portal, then choose **I sent it** and enter the M-Pesa code.

You cannot refund your own payment, or more than was paid.

## Pay an artist

1. Under **Artist payouts**, choose **Show details**. This is recorded.
2. Send the money with that service.
3. Choose **Mark as paid** and enter the reference. To refuse, give the reason. The artist sees it.

Somebody else must approve a payout to you.

## Each week

Choose **Compare last 7 days**. We ask each provider about every payment and list anything that differs.

## Alerts

| Alert | Do this |
|---|---|
| The amount differs | Access was not given. Look at the provider's record before anything else |
| Many failed payments | Look at the account. It may be someone testing stolen cards |
| A refund failed | Ask the provider, then the member |

Close each one with a note of what you found.

## If something goes wrong

- **Stuck on Waiting.** Choose **Ask again**. M-Pesa payments expire after 20 minutes, others after a day. A late confirmation is still accepted.
- **Not connected.** A developer must [add the keys](../developer/environment.md).
