"""Generate a simple client-facing guide: how campaign emails work."""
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
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    font(p.add_run(text), 16, True, (6, 95, 70))


def h2(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    font(p.add_run(text), 12, True, (15, 118, 110))


def para(text, size=11, after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.35
    font(p.add_run(text), size)


def bullet(text):
    p = doc.add_paragraph(style="List Bullet")
    p.clear()
    p.paragraph_format.space_after = Pt(3)
    font(p.add_run(text), 11)


# Title
t = doc.add_paragraph()
t.alignment = WD_ALIGN_PARAGRAPH.CENTER
font(t.add_run("MailFlow — How Your Emails Work"), 20, True, (6, 95, 70))

s = doc.add_paragraph()
s.alignment = WD_ALIGN_PARAGRAPH.CENTER
s.paragraph_format.space_after = Pt(12)
font(s.add_run("Simple guide for clients (Easy English)"), 11, False, (71, 85, 105))

# ========== EASY ENGLISH ==========
h1("1. Easy English")

h2("Think of 3 different jobs")
para(
    "When you send a campaign, three emails can be involved. "
    "Each one has a different job. They are not all the same."
)

bullet("SMTP email = the “pipe” that delivers the message (login for sending).")
bullet("From / Reply-To email = the address customers see, and where they reply.")
bullet("Forward email = a copy of every reply sent to your personal inbox.")

h2("Simple picture")
para("Customer receives your campaign")
para("        ↓")
para("Customer clicks Reply")
para("        ↓")
para("Reply goes to your From / Reply-To email")
para("        ↓")
para("Gmail automatically forwards a copy to your personal email")

h2("Example (replace with your real addresses)")
bullet("SMTP (pipe): sending-account@gmail.com")
bullet("From + Reply-To (what customers see): your-brand@gmail.com")
bullet("Forward (your personal copy): you@gmail.com")

h2("What you do in MailFlow")
bullet("Settings → Default from email = your brand email")
bullet("Settings → Default reply-to = same brand email")
bullet("SMTP provider stays on the sending account (the pipe)")

h2("What you do in Gmail (one-time)")
para("A) So Gmail allows sending “as” your brand email:")
bullet("Open the SMTP Gmail account")
bullet("Settings → Accounts → Send mail as → Add your brand email → verify")

para("B) So replies are forwarded to your personal email:")
bullet("Open your brand Gmail inbox")
bullet("Settings → Forwarding → Add your personal email → confirm → turn forwarding on")

h2("Daily sending limit (Gmail)")
para(
    "With Gmail SMTP, about 400 emails per day is a safe limit. "
    "Your list of 105 contacts can go in one campaign. "
    "Larger lists may need Amazon SES later."
)

h2("How to send a campaign (short steps)")
bullet("Campaigns → New campaign")
bullet("Choose audience list")
bullet("Write / design the email (Visual or HTML)")
bullet("Save → Send now → confirm")

# ========== ROMAN URDU ==========
h1("2. Roman Urdu (asani se)")

h2("3 alag kaam")
bullet("SMTP email = sirf bhejne ka rasta (pipe / login)")
bullet("From / Reply-To = jo customers ko dikhe, aur jahan reply aaye")
bullet("Forward = har reply ki copy aapki personal email pe")

h2("Seedha flow")
para("Aap campaign bhejte ho → customer ko email milti hai")
para("Customer Reply karta hai → reply brand email pe aati hai")
para("Gmail automatically copy personal email pe forward kar deta hai")

h2("MailFlow mein kya set karein")
bullet("From email = brand wali email")
bullet("Reply-To = wahi brand wali email")
bullet("SMTP provider = sending account (pipe) — yeh change na karein")

h2("Gmail mein ek dafa setup")
bullet("SMTP account mein: Send mail as → brand email add + verify")
bullet("Brand inbox mein: Forwarding → personal email add + on")

h2("Campaign kaise bhejein")
bullet("Campaigns → New")
bullet("List select karein")
bullet("Design / Visual edit")
bullet("Save → Send now")

h2("Yaad rakhein")
para(
    "Gmail se ek din mein zyada emails (roughly 400) safe limit hai. "
    "Bohot bari list ke liye baad mein SES use karna behtar hai."
)

out = Path(__file__).resolve().parents[1] / "docs" / "MailFlow-Email-Setup-Easy.docx"
doc.save(out)
print(f"Wrote {out}")
