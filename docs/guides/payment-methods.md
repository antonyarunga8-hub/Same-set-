# Ways to pay

Audience: Everyone

What you can pay with, and how you know a payment worked.

![Choosing how to pay](../../assets/screenshots/test-fixtures/payments/checkout.jpg)
*Test environment. The people, plans and plays shown are synthetic, and the music and payment services are stand-ins.*

## The choices

| Way | Where you pay | Currency | Renews by itself |
|---|---|---|---|
| [Visa or Mastercard](paying-by-card.md) | Paystack's page | KES, USD | If you choose it |
| [Airtel Money](airtel-money.md) | Paystack's page | KES | No |
| [Apple Pay](apple-pay.md) | Paystack's page, where offered | KES, USD | No |
| [M-Pesa](mpesa.md) | A prompt on your phone | KES | No |
| [PayPal](paypal.md) | PayPal's page | USD | No |

**Same Set Wallet** shows which are ready. Anything not connected says so and cannot be chosen.

## Steps

1. Open **Same Set Wallet** and choose something.
2. Pick a way to pay and check the amount.
3. Finish on the provider's page or your phone.

## When it counts as paid

Only when our server has asked the provider and it says yes, for the right amount. Coming back to the page is not enough. Until then you see **Waiting for the provider**. You can close the page and we will notify you.

![Waiting for M-Pesa to answer](../../assets/screenshots/test-fixtures/payments/waiting-for-mpesa.jpg)
*Test environment. The people, plans and plays shown are synthetic, and the music and payment services are stand-ins.*

## Receipts

Every payment has a number that starts with `SS` under **Payments and receipts**. Open one to print or save it.

## Stay safe

Same Set never asks for a card number, CVV or PIN. If a page on our address asks for one, stop and tell us.
