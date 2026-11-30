# Stewardry

Accounting software for UK sole traders and limited companies, with sole
traders the main audience. A Stewardry customer is a business that keeps its
books here and sends documents to its own customers through it.

## Language

### The business

**Organisation**:
One set of books in Stewardry, belonging to one business. A person who runs
two businesses, such as a sole trade and a company, has two organisations.
_Avoid_: Tenant, workspace, company

**Business type**:
The legal form of the business an organisation keeps books for: sole trader,
partnership, limited company or LLP. It decides the chart of accounts a new
organisation starts with and which apps it can use.
_Avoid_: Entity type, organisation type, legal form, company type

**Legal name**:
The name the business is known by in law: a sole trader's own name, or a
company's name exactly as Companies House holds it.
_Avoid_: Organisation name, company name

**Trading name**:
An optional name the business trades under instead of its legal name, written
together as "legal name, trading as trading name". Any business type can have
one.
_Avoid_: Brand name, display name, DBA

### Years and tax

**Financial year**:
The business's own twelve-month accounting period, which can start on any
day. Reports and the dashboard work in financial years.
_Avoid_: Fiscal year, accounting year, tax year

**Tax year**:
HMRC's year, always 6 April to 5 April. Only HMRC returns and allowances, such
as the mileage threshold, work in tax years.
_Avoid_: Financial year, fiscal year

**VAT registered**:
Whether the business is registered for VAT and so charges and reclaims it. A
business can be VAT registered before HMRC has issued its VAT number.
_Avoid_: VAT enabled, has VAT number

### Email

**Account email**:
An email from Stewardry to one of its own users about their Stewardry account,
such as confirming a sign-up, resetting a password or an invitation to an
organisation. Leads with the Stewardry brand.
_Avoid_: System email, auth email, notification

**Business email**:
An email a Stewardry customer's business sends to its own customer through
Stewardry, such as an invoice, quote, receipt or payment received. Leads
with the sending business's name, logo and colour; Stewardry appears only as a
small attribution at the foot.
_Avoid_: Customer email, transactional email, document email

### Documents

**Quote**:
A priced offer to a customer for work or goods, which the customer accepts or
declines and which can become an invoice. Called a quote everywhere the
business or its customers read it.
_Avoid_: Estimate, quotation

**Document title**:
The heading printed on a document, set per template. An invoice's title is
"VAT Invoice" while the business is VAT registered and "Invoice" otherwise,
unless the template names its own.
_Avoid_: Document name, header

**Payment terms**:
How long a customer has to pay an invoice: on receipt, or a number of days
after the invoice date. The business has default terms, and a customer can
have their own that override them; an invoice's due date comes from its
terms and can still be changed on that invoice.
_Avoid_: Credit terms, due days

**Payment details**:
The business's bank account details printed on its invoices so customers can
pay by bank transfer: account name, sort code, account number and the
reference to quote, which defaults to the invoice number.
_Avoid_: Bank details block, remittance details

**Free-text line**:
A document line that names no item: a description, quantity and rate, with
the income account it is booked to. It has no effect on stock.
_Avoid_: Custom line, ad-hoc item, misc line, itemless line

**Cash sale customer**:
The one customer a business's receipts belong to when the sale was to no one
in particular. Made the first time a receipt is saved without a customer.
_Avoid_: Walk-in customer, anonymous customer

**Overdue reminder**:
An email to a customer about an invoice still unpaid after its due date, sent
on a schedule the business sets. Off until the business turns it on, can be
muted for a single invoice, and stops once the invoice is paid.
_Avoid_: Dunning, chaser, late notice

**Line discount**:
A reduction on one line of an invoice, receipt, quote, credit note, bill or
vendor credit, given either as a percentage or as a fixed amount. VAT is
charged on the line after this discount.
_Avoid_: Item discount, entry discount

**Document discount**:
A reduction on a whole document, taken after every line discount. It also
lowers the amount VAT is charged on.
_Avoid_: Invoice discount, total discount

**Write-off date**:
The date a bad debt is recognised when an invoice is written off. Defaults to
the day it is written off; never earlier than the invoice date and never in a
locked period.
_Avoid_: Write-off posting date

### Recurring invoices

**Recurring profile**:
A saved invoice and a schedule. Each time the schedule comes round it makes a
new invoice from the saved one. The screens call these "Recurring invoices".
_Avoid_: Subscription, template, repeating invoice, recurring invoice profile

**Occurrence**:
One scheduled date of a recurring profile. It makes exactly one generated
invoice at 06:00 in the organisation's time zone, or fails and pauses the
profile.
_Avoid_: Run, cycle, instance

**Generated invoice**:
An ordinary invoice made by an occurrence. Once made it stands alone and keeps
only a link back to its profile; editing or deleting either leaves the other
alone.
_Avoid_: Child invoice, copy

**Profile action**:
What an occurrence does with the invoice it makes: leave it as a draft, post
it, or post it and email it to the customer. New profiles default to draft.
_Avoid_: Mode, delivery setting

**Posted invoice**:
An invoice written to the ledger (and to stock). Sending an invoice also posts
it; posting does not send it.
_Avoid_: Delivered invoice

### Online payment

**Payment link**:
The one web address an invoice has for its customer to view and pay it by
card without signing in. It stays payable until the invoice is paid or voided.
_Avoid_: Pay link, payment portal URL, checkout link

**Stripe clearing account**:
The account that holds card payments taken through Stripe until
Stripe pays them out to the business's real bank account. Card payments land
here gross; Stripe's fee is booked when the payout arrives.
_Avoid_: Stripe account, Stripe balance, undeposited funds

### Banking

**Bank match**:
The link between one bank statement line and the transactions it settles in
the books.
_Avoid_: Reconciliation, pairing

**Statement type**:
The type a bank statement gives a line, such as DD, FPI or Card payment, kept
on the imported line exactly as the bank wrote it.
_Avoid_: Transaction type, category, kind

**Running balance check**:
When a statement file has a balance column, the import preview's check that
each line moves the balance by its own amount, which finds a line missing
from or repeated in the file. It warns; it never stops the import.
_Avoid_: Reconciliation, balance validation

**Match-created payment**:
A payment received or bill payment that Stewardry records itself when a bank
line is matched to an invoice or bill. It belongs to the bank match and is
removed when the bank match is undone.
_Avoid_: Auto payment, system payment

### Reporting

**Accounting basis**:
Whether a report counts income and costs when they are invoiced or billed
(accrual basis) or when the money moves (cash basis). Each organisation has a
default basis; any report can be switched to the other.
_Avoid_: Accounting method, reporting basis

**Cash basis**:
Income and costs counted when money is received or paid. The default for a
sole trader; HMRC's default for sole traders since 2024/25.
_Avoid_: Cash accounting, receipts basis

**Accrual basis**:
Income and costs counted when invoiced or billed, whether or not they are paid.
The default for a limited company, which cannot use HMRC's cash basis.
_Avoid_: Accruals, traditional accounting

### Self Assessment

**Tax category**:
The box on HMRC's self-employment pages that an account's income or costs
are reported in, such as turnover, office costs or travel. Each account has
one; the business can change it.
_Avoid_: Tax code, SA103 mapping, HMRC category

**Allowable expense**:
A cost the business may deduct from its income when working out its taxable
profit.
_Avoid_: Deductible, tax-deductible expense, claimable

**Disallowable expense**:
A cost the business pays but may not deduct for tax, such as client
entertaining or the private share of a cost. It still appears in the books
and is reported to HMRC separately from allowable expenses.
_Avoid_: Non-deductible, add-back, private expense

**Business use percentage**:
How much of an account's costs is for the business rather than private use.
The rest is disallowable. Most accounts are 100% business use; a phone or car
used privately as well might be 70%.
_Avoid_: Private use percent, business proportion, apportionment

**Use of home**:
The flat monthly amount HMRC allows a sole trader or partner for working from
home, set by the hours worked there that month, claimed instead of a share of
the actual household costs.
_Avoid_: Home office allowance, working from home expense

**Self-employment summary**:
The report of a sole trader's or partnership's income and expenses for part or
all of one tax year, arranged in the boxes of HMRC's self-employment pages.
A partnership's summary covers the whole partnership, not each partner.
_Avoid_: SA103 report, tax report, Self Assessment report
