from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn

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
    m.add_run("Easy English guide — what each tab does, and the full flow of how MailFlow works."),
    10,
    False,
    (100, 116, 139),
)

h1("What is MailFlow?")
para(
    "MailFlow is an email marketing platform for teams. You manage contacts, design emails, "
    "send campaigns, run automations, collect leads from forms and landing pages, and see results."
)
para(
    "Each company works inside its own workspace. Your data stays separate from other workspaces."
)

h1("Full flow (start to finish)")
para("This is the normal path most users follow:")
bullet("1. Login and open your workspace")
bullet("2. Add contacts (Audience / Contacts)")
bullet("3. Organize them with Lists, Tags, or Segments")
bullet("4. Create or pick an Email Template")
bullet("5. Create a Campaign, choose audience, design the email")
bullet("6. Send now or schedule it")
bullet("7. Check results in Campaign report / Reports")
bullet("8. (Optional) Use Signup Forms, Landing Pages, and Automations to grow and nurture leads")

para(
    "In short: Collect people → Organize them → Design email → Send → Track results."
)

h1("Sidebar tabs — what happens in each one")

h2("Overview")
h2("Dashboard")
para(
    "Your home screen after login. It shows a quick summary of recent activity and key numbers "
    "so you can see what is happening in the workspace at a glance."
)

h2("Engage")
h2("Campaigns")
para("This is where you create and manage email campaigns.")
bullet("Create a new campaign (name, subject, sender details)")
bullet("Choose who should receive it (list / segment / audience)")
bullet("Open the email designer and build the email")
bullet("Save as draft, send now, or schedule for later")
bullet("Pause, resume, or cancel if needed")
bullet("Open a campaign to see its status and report")

h2("Automations")
para(
    "This is for automatic journeys. Example: someone joins a form → wait a few days → "
    "send a welcome email → add a tag. You build the steps once, and MailFlow runs them in the background."
)

h2("Audience")
h2("Audience")
para(
    "Audience overview of your people. Use this to understand the overall contact base "
    "before you dig into details."
)

h2("Contacts")
para("Your full contact list.")
bullet("Add a contact manually")
bullet("Search, filter, and sort")
bullet("Open a contact profile (notes, timeline, details)")
bullet("Import contacts from CSV")
bullet("Export contacts when needed")
bullet("Apply tags or add people to lists")

h2("Lists")
para(
    "Lists are simple groups you create yourself, like Newsletter, Customers, or Trial Users. "
    "You put contacts into a list, then use that list when sending a campaign."
)

h2("Tags")
para(
    "Tags are labels on contacts, like VIP, Lead, or Inactive. "
    "They help you filter and target the right people quickly."
)

h2("Segments")
para(
    "Segments are smart groups based on rules. Example: contacts with tag VIP and status Subscribed. "
    "The segment updates as contacts match or stop matching the rules."
)

h2("Capture")
h2("Signup Forms")
para(
    "Build forms to collect new emails. When someone submits the form, "
    "they are added (or updated) in your contacts. You can then use them in campaigns or automations."
)

h2("Landing Pages")
para(
    "Create simple pages for offers or lead capture. Visitors land on the page, fill details, "
    "and enter your audience."
)

h2("Email Templates")
para(
    "Reusable email designs. Create a template once, then reuse it in campaigns so you do not "
    "start from a blank email every time. You can also import Mailchimp-style HTML files or ZIP "
    "packs from Email Templates → Import templates."
)

h2("Insights")
h2("Reports")
para(
    "See how your emails performed — sends, opens, clicks, and related results. "
    "Use this after campaigns to understand what worked."
)

h2("Integrations")
para(
    "Connect MailFlow with other tools. This area is prepared for connections "
    "(for example ecommerce or other apps) so data can move between systems."
)

h2("Account")
h2("Team")
para(
    "Invite teammates to your workspace and set their role (Owner, Admin, or Member). "
    "This controls who can manage campaigns, settings, and other actions."
)

h2("Audit log")
para(
    "A history of important workspace actions. Useful when you want to see who changed what, and when."
)

h2("Billing")
para(
    "Your plan and billing area. Here you can see plan limits and manage subscription / upgrade options."
)

h2("API Keys")
para(
    "For developers. Create keys so other systems can safely talk to MailFlow through the API."
)

h2("Webhooks")
para(
    "Also for developers / integrations. Send automatic notifications to your other systems "
    "when something happens in MailFlow."
)

h2("Settings")
para(
    "General workspace settings — sender details, preferences, and related account configuration."
)

h1("Recommended demo path (for showing the product)")
bullet("Login")
bullet("Open Dashboard")
bullet("Go to Contacts → add one contact")
bullet("Go to Lists / Tags (show how people are organized)")
bullet("Go to Email Templates (show a design)")
bullet("Go to Campaigns → create campaign → select audience → open design")
bullet("Explain Send / Schedule")
bullet("Open campaign report / Reports")
bullet("Quickly show Signup Forms, Landing Pages, and Automations")
bullet("Show Team and Settings at the end")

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

out = r"d:\All projects\MailFlow\docs\MailFlow-Client-Guide.docx"
doc.save(out)
print(out)
