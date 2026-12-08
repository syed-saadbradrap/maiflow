from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn

doc = Document()

for section in doc.sections:
    section.top_margin = Inches(0.85)
    section.bottom_margin = Inches(0.85)
    section.left_margin = Inches(0.95)
    section.right_margin = Inches(0.95)


def set_run_font(run, size=11, bold=False, color=None):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    run.font.size = Pt(size)
    run.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)


def add_heading_custom(text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14 if level == 1 else 10)
    p.paragraph_format.space_after = Pt(6)
    run = p.add_run(text)
    if level == 1:
        set_run_font(run, 18, True, (6, 95, 70))
    elif level == 2:
        set_run_font(run, 14, True, (15, 118, 110))
    else:
        set_run_font(run, 12, True, (30, 41, 59))
    return p


def add_para(text, size=11, bold=False, space_after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.25
    run = p.add_run(text)
    set_run_font(run, size, bold)
    return p


def add_bullet(text):
    p = doc.add_paragraph(style="List Bullet")
    p.clear()
    p.paragraph_format.space_after = Pt(3)
    run = p.add_run(text)
    set_run_font(run, 11)
    return p


def add_step(num, title, body):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(2)
    run = p.add_run(f"Step {num}: {title}")
    set_run_font(run, 12, True, (6, 95, 70))
    add_para(body, space_after=8)


title = doc.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
title.paragraph_format.space_after = Pt(4)
set_run_font(title.add_run("MailFlow"), 28, True, (6, 95, 70))

sub = doc.add_paragraph()
sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
sub.paragraph_format.space_after = Pt(4)
set_run_font(sub.add_run("Simple Product Guide (Roman Urdu)"), 14, True, (51, 65, 85))

meta = doc.add_paragraph()
meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
meta.paragraph_format.space_after = Pt(16)
set_run_font(
    meta.add_run(
        "Is document mein asaan zubaan mein bataya gaya hai ke MailFlow kya hai, "
        "andar kya-kya hai, aur pura flow kaise kaam karta hai."
    ),
    10,
    False,
    (100, 116, 139),
)

add_heading_custom("1) MailFlow kya hai?", 1)
add_para(
    "MailFlow ek multi-tenant email marketing platform hai. Matlab: ek hi software ke andar "
    "kai companies / teams apna alag workspace bana sakti hain. Har workspace ke contacts, "
    "campaigns, aur data dusre se alag rehte hain."
)
add_para(
    "Isme aap audience (contacts) manage karte ho, email campaigns banate ho, automation "
    "chalati ho, forms / landing pages se leads collect karte ho, aur results (opens, clicks) dekhte ho."
)
add_para(
    "Simple socho: Mailchimp / similar tools jaisa flow — lekin MailFlow aap ka apna SaaS product hai."
)

add_heading_custom("2) Isme kya-kya hai? (Features list)", 1)

add_heading_custom("A. Login / Account / Workspace", 2)
add_bullet("Signup, Login, Logout")
add_bullet("Email verification aur password reset")
add_bullet("Organization / Workspace banana aur switch karna")
add_bullet("Team roles: Owner, Admin, Member")
add_bullet("Team invite + permissions (kaun kya kar sakta hai)")
add_bullet("Audit log (kaun ne kya change kiya — settings/audit)")

add_heading_custom("B. Audience (Contacts)", 2)
add_bullet("Contacts add / edit / delete")
add_bullet("Search, filter, sort, pagination")
add_bullet("Lists, Tags, Segments (dynamic groups)")
add_bullet("CSV import / export")
add_bullet("Contact profile, notes, timeline")
add_bullet("Unsubscribe / compliance safety")

add_heading_custom("C. Campaigns (Email bhejna)", 2)
add_bullet("Campaign create (draft)")
add_bullet("Audience select (list / segment / tags)")
add_bullet("Email design (visual designer) + templates")
add_bullet("Send now, Schedule, Pause / Resume / Cancel")
add_bullet("Batch sending (queue / worker ke through)")
add_bullet("Campaign report (sent, opens, clicks, bounces)")

add_heading_custom("D. Email Designer & Templates", 2)
add_bullet("Block based email layout")
add_bullet("Reusable templates")
add_bullet("Image / asset upload (with safety checks)")
add_bullet("Preview (sanitize kiya hua HTML)")

add_heading_custom("E. Automations", 2)
add_bullet("Workflow builder (trigger + steps)")
add_bullet("Example: form submit -> wait -> send email -> tag add")
add_bullet("Worker background mein steps chalata hai")

add_heading_custom("F. Signup Forms & Landing Pages", 2)
add_bullet("Signup forms banani / publish")
add_bullet("Landing pages create / edit")
add_bullet("Form submit hone par contact audience mein add hota hai")

add_heading_custom("G. Analytics & Tracking", 2)
add_bullet("Open tracking")
add_bullet("Click tracking")
add_bullet("Dashboard overview (recent activity / stats)")
add_bullet("Unsubscribe tracking")

add_heading_custom("H. Billing & Plans", 2)
add_bullet("Plans / entitlements (limits: contacts, emails, seats)")
add_bullet("Stripe checkout code ready hai")
add_bullet("Live payment ke liye Stripe keys chahiye hain")

add_heading_custom("I. Developer / Integrations", 2)
add_bullet("REST API (API keys se)")
add_bullet("Outbound webhooks (signed)")
add_bullet("Integrations scaffolding (Shopify/Woo etc. — OAuth credentials baad mein)")
add_bullet("SES bounce/complaint webhook support")

add_heading_custom("J. Platform Admin (Super Admin)", 2)
add_bullet("Poori platform manage (users, orgs, plans, system)")
add_bullet("Sirf platform admin emails ke liye")

add_heading_custom("3) Pura User Flow — shuru se end tak", 1)
add_para("Neeche asaan steps mein poora flow hai. Client / demo ke liye yahi path follow karo.")

add_step(
    1,
    "Account banao / Login karo",
    "Website kholo -> Signup ya Login. Email + password se sign in. Agar seed/demo account hai to usi se login. "
    "Login ke baad system session banata hai (Better Auth) aur aap ko dashboard pe le jata hai.",
)
add_step(
    2,
    "Workspace / Organization select",
    "Har user kisi organization ka member hota hai. Dashboard pe aap apna active workspace dekhte ho. "
    "Agar multiple workspaces hain to switch kar sakte ho. Is workspace ke andar ka saara data isolated hota hai.",
)
add_step(
    3,
    "Team setup (optional)",
    "Settings -> Team pe jao. Invite bhejo. Invite accept hone ke baad naya member Owner/Admin/Member role ke sath join hota hai. "
    "Permissions decide karti hain ke kaun campaign send kar sakta hai, settings change kar sakta hai, waghera.",
)
add_step(
    4,
    "Audience / Contacts add karo",
    "Audience / Contacts page pe jao. Manually contact add karo, ya CSV import chalao. "
    "Contacts ko Lists aur Tags do. Segments se dynamic rules banao (jaise: tag = vip AND status = subscribed).",
)
add_step(
    5,
    "Template / Design ready karo",
    "Templates section se template banao, ya campaign ke andar Email Designer kholo. "
    "Blocks add karo (text, image, button). Save karo. Preview check karo.",
)
add_step(
    6,
    "Campaign banao",
    "Campaigns -> New Campaign. Name, subject, from details set karo. Audience choose karo (list/segment). "
    "Design attach / edit karo. Draft save hota hai.",
)
add_step(
    7,
    "Send / Schedule",
    "Confirm send pe campaign queue mein chali jati hai. Schedule bhi set kar sakte ho. "
    "Pause / Resume / Cancel options milte hain. Background worker recipients ko batches mein email bhejta hai "
    "(development provider / SMTP / SES — jo configured ho).",
)
add_step(
    8,
    "Results dekho",
    "Campaign report / analytics pe opens, clicks, failures, unsubscribes dikhte hain. "
    "Tracking links / pixels se events record hote hain. Dashboard pe summary milti hai.",
)
add_step(
    9,
    "Automation / Forms (extra growth loop)",
    "Signup form ya landing page publish karo. Visitor form bharta hai -> contact create / update. "
    "Automation trigger fire hota hai -> emails / waits / tags automatically chalte rehte hain.",
)
add_step(
    10,
    "Billing / Limits (jab live Stripe ho)",
    "Plan ke mutabiq limits apply hoti hain (contacts, monthly sends, team seats). "
    "Upgrade ke liye Stripe checkout use hota hai. Abhi live keys ke baghair real payment nahi chalta.",
)

add_heading_custom("4) System andar se kaise kaam karta hai? (Simple architecture)", 1)
add_para("Technical words thode English mein hain taake samajh aasaan rahe:")
add_bullet("Frontend / UI: Next.js + React — jo pages aap browser mein dekhte ho")
add_bullet("Auth: Better Auth — login/session/organization manage karta hai")
add_bullet("Database: PostgreSQL + Prisma — saara data save (contacts, campaigns, users)")
add_bullet("Queue / Worker: Redis + BullMQ — schedule, bulk send, automation waits background mein")
add_bullet("Email providers: Development (testing), SMTP, Amazon SES (live send)")
add_bullet("Files / Assets: uploads (images) with safety checks")
add_bullet("Billing: Stripe integration (keys chahiye)")
add_bullet("Hosting example: Vercel pe web app; DB Neon; worker alag process pe chalna chahiye")
add_para(
    "Important baat: Website (Next.js) aur Worker alag hain. Agar worker na chale, to schedule / queue jobs properly process nahi hongi."
)

add_heading_custom("5) Click-path Demo (client ko dikhane ke liye)", 1)
add_para("Ye short path client overview ke liye best hai:")
add_bullet("1) Login")
add_bullet("2) Dashboard overview dikhao")
add_bullet("3) Audience -> naya contact add -> list mein dikhao")
add_bullet("4) Campaigns -> new campaign -> audience select -> design open")
add_bullet("5) Draft save / send flow explain (live SES na ho to development send / schedule concept batao)")
add_bullet("6) Templates / Automations / Forms briefly dikhao")
add_bullet("7) Settings -> Team / Billing / Audit mention karo")
add_bullet("8) End pe analytics / report screen dikhao")

add_heading_custom("6) Roles simple samajh", 1)
add_bullet("Owner: workspace ka full control")
add_bullet("Admin: mostly manage kar sakta hai (team/settings policies ke mutabiq)")
add_bullet("Member: limited access (zyada tar day-to-day kaam, permissions ke hisaab se)")
add_bullet("Platform Admin: poori SaaS platform control (sab organizations)")

add_heading_custom("7) Abhi kya ready hai / kya credentials maangta hai", 1)
add_para("Code / product side pe zyada cheezein ready hain. Live production ke kuch hisse credentials mangte hain:")
add_bullet("Live email send: Amazon SES / SMTP setup + domain DNS (SPF/DKIM/DMARC)")
add_bullet("Live payments: Stripe keys + price IDs")
add_bullet("Background jobs: Redis URL + worker process running")
add_bullet("Integrations OAuth: Shopify/Woo/Google app credentials")
add_para(
    "Bina inke app chal sakti hai (UI, contacts, drafts, designer, auth, admin), "
    "lekin real email / real payment / deep queue processing limited rahegi."
)

add_heading_custom("8) Ek line mein poora idea", 1)
add_para(
    "MailFlow = Workspace login -> Contacts collect -> Email design -> Campaign / Automation send -> Tracking & reports. "
    "Har company ka data alag, team roles ke sath, SaaS style billing aur admin panel ke sath."
)

note = doc.add_paragraph()
note.paragraph_format.space_before = Pt(18)
set_run_font(
    note.add_run(
        "Note: Ye guide non-technical / client understanding ke liye Roman Urdu mein likhi gayi hai. "
        "English terms wahan use kiye gaye hain jahan product feature ka naam English hi common hai "
        "(Campaign, Segment, Workspace, etc.)."
    ),
    9,
    False,
    (100, 116, 139),
)

out = r"d:\All projects\MailFlow\docs\MailFlow-Guide-Roman-Urdu.docx"
doc.save(out)
print(out)
