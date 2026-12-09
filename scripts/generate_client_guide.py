from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from pathlib import Path

doc = Document()

for section in doc.sections:
    section.top_margin = Inches(0.9)
    section.bottom_margin = Inches(0.9)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(1.0)


def font(run, size=11, bold=False, color=None):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    run.font.size = Pt(size)
    run.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)


def h1(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(16)
    p.paragraph_format.space_after = Pt(6)
    font(p.add_run(text), 18, True, (6, 95, 70))


def h2(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(4)
    font(p.add_run(text), 13, True, (15, 118, 110))


def para(text, size=11, after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.3
    font(p.add_run(text), size)


def bullet(text):
    p = doc.add_paragraph(style="List Bullet")
    p.clear()
    p.paragraph_format.space_after = Pt(3)
    font(p.add_run(text), 11)


# Title
t = doc.add_paragraph()
t.alignment = WD_ALIGN_PARAGRAPH.CENTER
font(t.add_run("MailFlow"), 26, True, (6, 95, 70))

s = doc.add_paragraph()
s.alignment = WD_ALIGN_PARAGRAPH.CENTER
s.paragraph_format.space_after = Pt(4)
font(s.add_run("Client Walkthrough Guide"), 14, True, (51, 65, 85))

m = doc.add_paragraph()
m.alignment = WD_ALIGN_PARAGRAPH.CENTER
m.paragraph_format.space_after = Pt(18)
font(
    m.add_run(
        "Easy English guide for demos and client handoff. "
        "What each tab does, and the full product flow."
    ),
    10,
    False,
    (100, 116, 139),
)

h1("What is MailFlow?")
para(
    "MailFlow is an email marketing platform for teams. You manage contacts, design emails, "
    "send campaigns, run automations, collect leads from forms and landing pages, and review results."
)
para(
    "Each company works inside its own workspace. Your data stays separate from other workspaces."
)

h1("Full flow (start to finish)")
para("This is the normal path most users follow:")
bullet("1. Login and open your workspace")
bullet("2. Add contacts (Contacts) or import a CSV")
bullet("3. Organize people with Lists, Tags, or Segments")
bullet("4. Create or import Email Templates")
bullet("5. Create a Campaign, choose audience, design the email")
bullet("6. Send now or schedule it")
bullet("7. Check results in the campaign report / Reports")
bullet("8. Optional: Signup Forms, Landing Pages, and Automations for ongoing growth")

para("In short: Collect people → Organize them → Design email → Send → Track results.")

h1("Sidebar tabs — what happens in each one")

h2("Overview")
h2("Dashboard")
para(
    "Home screen after login. Shows audience size, campaign and email stats, recent campaigns, "
    "activity, a getting-started checklist, and a 7-day audience growth chart."
)

h2("Engage")
h2("Campaigns")
para("Create and manage email campaigns.")
bullet("Create a campaign (name, subject, sender details)")
bullet("Choose who receives it (list / segment / audience)")
bullet("Open the visual email designer")
bullet("Save as draft, send now, or schedule later")
bullet("Pause, resume, or cancel when needed")
bullet("Open a campaign to see status and report")

h2("Automations")
para(
    "Automatic journeys. Example: someone submits a form → wait a few days → "
    "send a welcome email → add a tag. Build the steps once; MailFlow runs them in the background."
)

h2("Audience")
h2("Audience")
para("High-level view of your contact base before you dig into details.")

h2("Contacts")
para("Your full contact list.")
bullet("Add a contact manually")
bullet("Search, filter, and sort")
bullet("Open a contact profile (notes, timeline, details)")
bullet("Import contacts from CSV (bulk)")
bullet("Export contacts when needed")
bullet("Apply tags or add people to lists")

h2("Lists")
para(
    "Simple groups you create yourself, such as Newsletter or Customers. "
    "Put contacts into a list, then use that list when sending a campaign."
)

h2("Tags")
para(
    "Labels on contacts, such as VIP or Lead. Useful for filtering and targeting quickly."
)

h2("Segments")
para(
    "Smart groups based on rules. Example: tag = VIP and status = Subscribed. "
    "The segment updates as contacts match or stop matching the rules."
)

h2("Capture")
h2("Signup Forms")
para(
    "Build forms to collect new emails. When someone submits, they are added or updated "
    "in Contacts, and can enter campaigns or automations."
)

h2("Landing Pages")
para(
    "Simple pages for offers or lead capture. Visitors land on the page, fill details, "
    "and enter your audience. Images are added by upload (not by pasting a URL)."
)

h2("Email Templates")
para("Reusable email designs for campaigns.")
bullet("Create a blank template or start from a built-in starter")
bullet("Edit in the visual designer")
bullet("Import Mailchimp-style HTML files or ZIP packs (Import templates)")
bullet("Images in the designer: upload a file or pick from your media library (no image URL field)")

h2("Insights")
h2("Reports")
para(
    "See how emails performed — sends, opens, clicks, and related results. "
    "Use this after campaigns to understand what worked."
)

h2("Integrations")
para(
    "Connect MailFlow with other tools. This area is prepared for connections "
    "so data can move between systems when provider credentials are configured."
)

h2("Account")
h2("Team")
para(
    "Invite teammates and set roles (Owner, Admin, or Member). "
    "This controls who can manage campaigns, settings, and other actions."
)

h2("Audit log")
para("History of important workspace actions — who changed what, and when.")

h2("Billing")
para(
    "Plans, usage limits, and subscription options. Payment is not on the Dashboard — "
    "it lives here under Billing. Live paid checkout needs Stripe keys configured."
)

h2("API Keys")
para("For developers. Create keys so other systems can talk to MailFlow through the API.")

h2("Webhooks")
para(
    "For developers / integrations. Send automatic notifications to other systems "
    "when something happens in MailFlow."
)

h2("Settings")
para("General workspace settings — sender defaults, preferences, and related configuration.")

h1("Images — how they work")
para(
    "Wherever you add an image (email designer, landing page, social/OG image), "
    "you upload a file directly. There is no “paste image URL” option in those screens. "
    "You can also reuse images already uploaded to your media library."
)

h1("Templates import (Mailchimp-style)")
para("Path: Email Templates → Import templates")
bullet("Upload one or more .html / .htm files")
bullet("Or upload a .zip that contains HTML plus images")
bullet("Review names and categories, then import")
bullet("Imported templates open in the MailFlow designer for further edits")

h1("Recommended demo path")
bullet("Login")
bullet("Open Dashboard")
bullet("Contacts → add one contact (or show CSV import)")
bullet("Lists / Tags → show organization")
bullet("Email Templates → show designer + Import templates")
bullet("Campaigns → create → pick audience → open design")
bullet("Explain Send / Schedule")
bullet("Open report / Reports")
bullet("Quick look at Signup Forms, Landing Pages, Automations")
bullet("Team and Billing at the end")

h1("Honest notes for the client")
bullet("Campaign UI, contacts, templates, forms, and reports are ready to walk through")
bullet("Live bulk email to real inboxes needs SES/SMTP setup + sending enabled")
bullet("Live card payments need Stripe keys")
bullet("Scheduled / queue-heavy jobs work best with Redis + a worker process")

h1("One-line summary")
para(
    "MailFlow helps you collect contacts, organize them, design emails, send campaigns "
    "(or automations), and track results — all inside one workspace."
)

note = doc.add_paragraph()
note.paragraph_format.space_before = Pt(20)
font(
    note.add_run("Prepared for client walkthrough. Focus: product flow and what each tab does."),
    9,
    False,
    (100, 116, 139),
)

out_dir = Path(r"d:\All projects\MailFlow\docs")
out_dir.mkdir(parents=True, exist_ok=True)
primary = out_dir / "MailFlow-Client-Guide.docx"
fallback = out_dir / "MailFlow-Client-Guide-Ready.docx"

try:
    doc.save(str(primary))
    print(primary)
except PermissionError:
    doc.save(str(fallback))
    print(fallback)
