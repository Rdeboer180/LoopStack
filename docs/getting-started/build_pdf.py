#!/usr/bin/env python3
"""Builds docs/LoopStack-Getting-Started.pdf: a short interactive guide for people new to LoopStack.

Interactive parts: a clickable contents page, checkboxes to tick off each step, a notes box,
buttons that open the download, the sample setup and the bug-report form, and PDF bookmarks.
It never asks for a token or any health data, and no field in it is ever sent anywhere.

Run (needs reportlab):  python3 docs/getting-started/build_pdf.py
"""
import os
from reportlab.lib.colors import HexColor, white
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.platypus import Paragraph

HERE = os.path.dirname(os.path.abspath(__file__))
pdfmetrics.registerFont(TTFont('Inter', os.path.join(HERE, 'fonts', 'Inter-Regular.ttf')))
pdfmetrics.registerFont(TTFont('Inter-SemiBold', os.path.join(HERE, 'fonts', 'Inter-SemiBold.ttf')))
registerFontFamily('Inter', normal='Inter', bold='Inter-SemiBold', italic='Inter', boldItalic='Inter-SemiBold')
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'LoopStack-Getting-Started.pdf')
SHOT = os.path.join(ROOT, 'desktop', 'screenshots', 'dashboard.png')

REPO = 'https://github.com/Rdeboer180/LoopStack'
URL_RELEASE = REPO + '/releases/latest'
URL_BUG = REPO + '/issues/new?template=bug_report.yml'
URL_IDEA = REPO + '/issues/new?template=feature_request.yml'
URL_ISSUES = REPO + '/issues'
URL_REPO = REPO

# Tokens from src/styles/tokens.css, written out because a PDF can't read CSS variables.
GREEN = HexColor('#5CC25C')
GREEN_INK = HexColor('#2E7D32')
GREEN_SOFT = HexColor('#E8F6E8')
INK = HexColor('#0E1216')
INK_700 = HexColor('#3C434A')
INK_500 = HexColor('#5F676F')
LINE = HexColor('#E3E5E8')
SURFACE = HexColor('#F6F7F8')
WARN_SOFT = HexColor('#FDF3DB')
WARN_INK = HexColor('#8A5A00')
LOW_INK = HexColor('#C0392B')
LINK = HexColor('#2B527D')

W, H = 612, 792
M = 48
CW = W - 2 * M

S = {
    'h1': ParagraphStyle('h1', fontName='Inter-SemiBold', fontSize=30, leading=34, textColor=INK),
    'h2': ParagraphStyle('h2', fontName='Inter-SemiBold', fontSize=21, leading=25, textColor=INK),
    'h3': ParagraphStyle('h3', fontName='Inter-SemiBold', fontSize=12.5, leading=16, textColor=INK),
    'p': ParagraphStyle('p', fontName='Inter', fontSize=10.5, leading=15, textColor=INK_700, alignment=TA_LEFT),
    'small': ParagraphStyle('small', fontName='Inter', fontSize=9, leading=12.5, textColor=INK_500),
    'lead': ParagraphStyle('lead', fontName='Inter', fontSize=13, leading=19, textColor=INK_700),
    'code': ParagraphStyle('code', fontName='Courier', fontSize=9, leading=13, textColor=INK),
    'btn': ParagraphStyle('btn', fontName='Inter-SemiBold', fontSize=10.5, leading=13, textColor=INK, alignment=1),
}

c = canvas.Canvas(OUT, pagesize=(W, H))
c.setTitle('Getting started with LoopStack')
c.setAuthor('Ryan DeBoer')
c.setSubject('An interactive guide to installing and connecting LoopStack, an open-source Mac app for people who use Loop')
c.setCreator('LoopStack docs')
form = c.acroForm
state = {'y': H - M, 'page': 1, 'n': 0}


def para(text, style='p', x=M, w=CW, gap=6):
    p = Paragraph(text, S[style])
    _, h = p.wrap(w, 1000)
    p.drawOn(c, x, state['y'] - h)
    state['y'] -= h + gap
    return h


def space(n):
    state['y'] -= n


def rule():
    c.setStrokeColor(LINE)
    c.setLineWidth(1)
    c.line(M, state['y'], W - M, state['y'])
    state['y'] -= 12


def footer():
    c.setFont('Inter', 8.5)
    c.setFillColor(INK_500)
    c.drawString(M, 28, 'LoopStack getting started  |  Not medical advice. Observations only.')
    c.drawRightString(W - M, 28, f'{state["page"]}')
    c.linkRect('', 'contents', (W - M - 90, 22, W - M - 14, 38), relative=0, thickness=0)
    c.setFillColor(LINK)
    c.drawRightString(W - M - 20, 28, 'Contents')
    c.setFillColor(INK_500)


def new_page(key, title, level=0):
    if state['page'] > 1 or state['n'] > 0:
        footer()
        c.showPage()
        state['page'] += 1
    state['n'] += 1
    state['y'] = H - M
    c.bookmarkPage(key)
    c.addOutlineEntry(title, key, level=level, closed=False)


def step_header(n, title):
    c.setFillColor(GREEN)
    c.circle(M + 14, state['y'] - 14, 14, stroke=0, fill=1)
    c.setFillColor(INK)
    c.setFont('Inter-SemiBold', 14)
    c.drawCentredString(M + 14, state['y'] - 19, str(n))
    p = Paragraph(title, S['h2'])
    _, h = p.wrap(CW - 44, 100)
    p.drawOn(c, M + 44, state['y'] - 22)
    state['y'] -= max(34, h + 10)


def button(label, url, w=None, x=None):
    w = w or CW
    x = M if x is None else x
    h = 30
    y = state['y'] - h
    c.setFillColor(GREEN)
    c.roundRect(x, y, w, h, 15, stroke=0, fill=1)
    p = Paragraph(label, S['btn'])
    _, ph = p.wrap(w - 20, h)
    p.drawOn(c, x + 10, y + (h - ph) / 2)
    c.linkURL(url, (x, y, x + w, y + h), relative=0, thickness=0)
    state['y'] -= h + 8


def two_buttons(a, b):
    w = (CW - 12) / 2
    h = 30
    y = state['y'] - h
    for i, (label, url) in enumerate((a, b)):
        x = M + i * (w + 12)
        c.setFillColor(GREEN)
        c.roundRect(x, y, w, h, 15, stroke=0, fill=1)
        p = Paragraph(label, S['btn'])
        _, ph = p.wrap(w - 20, h)
        p.drawOn(c, x + 10, y + (h - ph) / 2)
        c.linkURL(url, (x, y, x + w, y + h), relative=0, thickness=0)
    state['y'] -= h + 8


def check(label, name, w=CW):
    p = Paragraph(label, S['p'])
    _, h = p.wrap(w - 30, 200)
    top = state['y']
    form.checkbox(name=name, x=M, y=top - 14, size=14, borderColor=INK_500, fillColor=white, textColor=GREEN_INK,
                  borderWidth=1.2, checked=False, forceBorder=True, tooltip=label.replace('<b>', '').replace('</b>', ''))
    p.drawOn(c, M + 26, top - h)
    state['y'] -= max(h, 16) + 7


def callout(text, kind='note', w=CW):
    bg, bar = {'note': (GREEN_SOFT, GREEN), 'warn': (WARN_SOFT, WARN_INK), 'stop': (HexColor('#FDECEC'), LOW_INK)}[kind]
    p = Paragraph(text, S['p'])
    _, h = p.wrap(w - 34, 400)
    box = h + 20
    y = state['y'] - box
    c.setFillColor(bg)
    c.roundRect(M, y, w, box, 8, stroke=0, fill=1)
    c.setFillColor(bar)
    c.rect(M, y, 4, box, stroke=0, fill=1)
    p.drawOn(c, M + 20, y + 10)
    state['y'] -= box + 10


def code(lines):
    h = 14 * len(lines) + 16
    y = state['y'] - h
    c.setFillColor(SURFACE)
    c.setStrokeColor(LINE)
    c.roundRect(M, y, CW, h, 6, stroke=1, fill=1)
    c.setFillColor(INK)
    c.setFont('Courier', 9)
    for i, ln in enumerate(lines):
        c.drawString(M + 12, y + h - 18 - i * 14, ln)
    state['y'] -= h + 10


def table(rows, widths, head=True):
    for ri, row in enumerate(rows):
        paras = [Paragraph(cell, S['h3'] if (head and ri == 0) else S['p']) for cell in row]
        hs = [p.wrap(widths[i] - 16, 400)[1] for i, p in enumerate(paras)]
        rh = max(hs) + 14
        y = state['y'] - rh
        if head and ri == 0:
            c.setFillColor(SURFACE)
            c.rect(M, y, sum(widths), rh, stroke=0, fill=1)
        c.setStrokeColor(LINE)
        c.line(M, y, M + sum(widths), y)
        x = M
        for i, p in enumerate(paras):
            p.drawOn(c, x + 8, y + rh - 7 - hs[i])
            x += widths[i]
        state['y'] -= rh


def notes_box(name, label, h=60):
    para(label, 'small', gap=3)
    y = state['y'] - h
    form.textfield(name=name, x=M, y=y, width=CW, height=h, borderColor=LINE, fillColor=SURFACE, textColor=INK,
                   borderWidth=1, fontName='Helvetica', fontSize=10, fieldFlags='multiline', forceBorder=True,
                   tooltip=label)
    state['y'] -= h + 10


# ------------------------------------------------------------------ cover and contents
new_page('contents', 'Contents')
c.setFillColor(GREEN)
c.roundRect(M, state['y'] - 46, 46, 46, 12, stroke=0, fill=1)
c.setFillColor(INK)
c.setFont('Inter-SemiBold', 22)
c.drawCentredString(M + 23, state['y'] - 32, 'LS')
state['y'] -= 66
para('Getting started with LoopStack', 'h1', gap=8)
para('A Mac app for people who use open-source Loop. It reads your own Nightscout and shows what your glucose, your meals and Loop did, in plain words.', 'lead', gap=14)
callout('<b>About 15 minutes.</b> You can look around with a made-up patient before you connect anything. Tick the boxes as you go. They work in Preview and Adobe Reader, and nothing you type here leaves this file.', 'note')
callout('<b>LoopStack is not a medical device and gives no medical advice.</b> It describes what already happened in your data. It never tells you what to dose, and it never changes your pump, pod or Loop. Talk to your care team before you change any setting.', 'warn')

para('Jump to a step', 'h3', gap=6)
toc = [
    ('before', 'Before you start', 'What you need'),
    ('get', '1. Get the app', 'Download it, or build it yourself'),
    ('open', '2. Open it the first time', 'macOS asks you to approve it once'),
    ('connect', '3. Connect your Nightscout', 'A read-only token, never your API secret'),
    ('tour', '4. Look around', 'Your dashboard, favorite foods, Site day'),
    ('visit', '5. Take it to your visit', 'The care-team review'),
    ('help', 'Something not working?', 'Fixes, and how to tell me'),
]
for key, title, sub in toc:
    y = state['y'] - 34
    c.setFillColor(SURFACE)
    c.roundRect(M, y, CW, 30, 8, stroke=0, fill=1)
    c.setFillColor(INK)
    c.setFont('Inter-SemiBold', 11)
    c.drawString(M + 14, y + 11, title)
    c.setFillColor(INK_500)
    c.setFont('Inter', 9.5)
    c.drawRightString(W - M - 14, y + 11, sub)
    c.linkRect('', key, (M, y, W - M, y + 30), relative=0, thickness=0)
    state['y'] -= 36

# ------------------------------------------------------------------ before you start
new_page('before', 'Before you start')
para('Before you start', 'h2', gap=10)
para('LoopStack runs on your Mac and reads data you already have. It has no account and no server. Check you have these:', 'p', gap=10)
check('<b>A Mac with Apple silicon</b> (M1 or later). Click the Apple menu, then <b>About This Mac</b>. If it says "Chip: Apple M-something", you are set. Intel Macs are not supported yet.', 'need_mac')
check('<b>A Nightscout site</b> that your Loop uploads to. LoopStack reads it. It never writes to it.', 'need_ns')
check('<b>Admin access to that Nightscout site</b>, to make a read-only token (step 3). If someone else runs it for you, ask them to make one.', 'need_admin')
check('<i>Optional:</i> an Anthropic API key if you want to ask questions about your data. Skip this for now.', 'need_ai')
space(6)
callout('<b>What is not here yet.</b> LoopStack for iPhone is not available to the public yet. Glucose can show in mg/dL or mmol/L (Settings, Glucose units), but older downloads only have mg/dL. The Mac widget has to be built from source and needs Xcode. See "Something not working?" for details.', 'warn')
para('Your notes', 'h3', gap=4)
notes_box('notes_before', 'Anything to ask your care team, or to remember while you set up (stays in this file)', 90)

# ------------------------------------------------------------------ 1 get the app
new_page('get', '1. Get the app')
step_header(1, 'Get the app')
para('Pick one. Most people should take the first.', 'p', gap=10)
para('A. Download it (easiest)', 'h3', gap=4)
para('Open the latest release, download the file ending in <b>.dmg</b>, open it and drag <b>LoopStack</b> into your Applications folder.', 'p', gap=8)
button('Open the latest release on GitHub', URL_RELEASE)
para('The download can be a little behind the source. Newer tiles, like Site day, show up here first if you build it yourself (B).', 'small', gap=6)
check('I downloaded the .dmg and dragged LoopStack to Applications', 'get_dmg')
space(8)
para('B. Build it yourself', 'h3', gap=4)
para('Use this if you want the newest features before they are in a release. You need Node.js 20 or later and Git. In Terminal, run these one at a time:', 'p', gap=8)
code([
    'git clone https://github.com/Rdeboer180/LoopStack.git',
    'cd LoopStack',
    'npm install',
    'npm --prefix desktop install',
    'npm run desktop:dist',
    'open desktop/release/mac-arm64/LoopStack.app',
])
check('I built it and the app opened', 'get_build')
space(8)
para('C. Have an AI assistant do it', 'h3', gap=4)
para('If you use Claude Code or a similar assistant that can run commands on your Mac, paste the prompt from <b>SETUP-WITH-AI.md</b> in the repository. It explains each step first and asks before it installs anything. It will never ask you to paste a token into the chat, and you should not.', 'p', gap=8)
button('Open SETUP-WITH-AI.md', URL_REPO + '/blob/main/SETUP-WITH-AI.md')

# ------------------------------------------------------------------ 2 open first time
new_page('open', '2. Open it the first time')
step_header(2, 'Open it the first time')
para('LoopStack is not notarized by Apple yet, so macOS stops the first launch with a message like "LoopStack can\'t be opened". That is expected. You approve it once.', 'p', gap=10)
check('Double-click <b>LoopStack</b> in Applications. When macOS stops it, click <b>Done</b> (not Move to Trash).', 'open_try')
check('Open <b>System Settings</b>, then <b>Privacy &amp; Security</b>, and scroll to the bottom.', 'open_settings')
check('Next to the message about LoopStack, click <b>Open Anyway</b>, then confirm with your password or Touch ID.', 'open_anyway')
check('LoopStack opens on a made-up patient named Sam. Everything you see is synthetic.', 'open_sample')
space(6)
callout('If you built it yourself, you will not see this message. If the message does not appear in Privacy &amp; Security, try opening the app once more and check again.', 'note')
para('Try this before you connect anything', 'h3', gap=6)
check('Click a tile\'s <b>Details</b> to open it full screen, then go back.', 'open_tile')
check('Click <b>Edit layout</b> (top right), drag a tile, and choose <b>Done</b>.', 'open_edit')
check('Open <b>Care-team review</b> in the left menu and look at the one-page packet.', 'open_review')

# ------------------------------------------------------------------ 3 connect nightscout
new_page('connect', '3. Connect your Nightscout')
step_header(3, 'Connect your Nightscout')
para('You give LoopStack your Nightscout address and a <b>read-only</b> token. It reads the last 30 days. It keeps the token in your Mac\'s keychain.', 'p', gap=10)
para('Make a read-only token (in Nightscout, in your browser)', 'h3', gap=6)
check('Open your Nightscout site and click the menu (three lines), then <b>Admin Tools</b>. Sign in with your API secret if asked.', 'conn_admin')
check('Under <b>Subjects</b>, click <b>Add new Subject</b>. Name it "LoopStack". For roles, type <b>readable</b>. Save.', 'conn_subject')
check('Click the link or the <b>Access Token</b> shown next to the subject and copy the token. It looks like <b>loopstack-1a2b3c4d5e6f7a8b</b>.', 'conn_copy')
space(4)
callout('<b>Never use your API_SECRET in LoopStack.</b> It can change everything on your Nightscout. The <b>readable</b> role can only look. Do not paste the token into a chat, an email, a GitHub issue or this PDF.', 'stop')
para('Connect it (in LoopStack)', 'h3', gap=6)
check('Open <b>Settings</b> (the gear at the bottom of the left menu). Under <b>Your data</b>, enter your Nightscout address, like <b>https://yoursite.example.com</b>, and the token.', 'conn_enter')
check('Choose <b>Connect</b>. The first read can take up to a minute.', 'conn_go')
check('Your own numbers appear, and the top of the window no longer says "made-up patient".', 'conn_ok')
space(4)
para('To go back to the sample patient, choose <b>Show the sample patient</b> or <b>Disconnect</b> in the same place.', 'small', gap=6)
para('If nothing loads', 'h3', gap=4)
para('Check the address opens in your browser. Check the token has the <b>readable</b> role. Make sure the address starts with <b>https://</b> and has no trailing words or spaces.', 'p', gap=4)

# ------------------------------------------------------------------ 4 tour
new_page('tour', '4. Look around')
step_header(4, 'Look around')
if os.path.exists(SHOT):
    img_w = 330
    img_h = img_w * 1800 / 2880
    ix = M + (CW - img_w) / 2
    c.setStrokeColor(LINE)
    c.roundRect(ix - 1, state['y'] - img_h - 1, img_w + 2, img_h + 2, 6, stroke=1, fill=0)
    c.drawImage(SHOT, ix, state['y'] - img_h, img_w, img_h, mask='auto')
    state['y'] -= img_h + 6
    para('The dashboard with the made-up patient. Yours shows your own data.', 'small', gap=6)
table([
    ['Tile', 'What it shows'],
    ['Glucose now', 'Your latest reading, trend, Loop status, active insulin and carbs'],
    ['Daily trend heads-ups', 'Weekday stretches that often run low or high, like "Fridays 3 to 6pm"'],
    ['Day tracker', 'Glucose, insulin, carbs and exercise hour by hour for one weekday'],
    ['What Loop did', 'Insulin delivered against scheduled, 14 days by 24 hours, in plain words'],
    ['Favorite foods', 'Each meal you repeat: how far out of range it went, and how long glucose took to settle'],
    ['Site day <i>(new)</i>', 'Time in range on day 1, 2, 3 of your pump site, across your recent site changes'],
], [150, CW - 150])
space(10)
para('Try these', 'h3', gap=6)
check('Open <b>Favorite foods</b> and click a card to see your median curve after that food.', 'tour_fav')
check('Open <b>Site day</b>. It says "not enough yet" until you have at least 4 site changes logged in Loop. That is on purpose.', 'tour_site')
check('Use <b>Edit layout</b> to add, remove and resize tiles, then save a layout.', 'tour_layout')

# ------------------------------------------------------------------ 5 visit
new_page('visit', '5. Take it to your visit')
step_header(5, 'Take it to your visit')
para('The <b>Care-team review</b> is a one-page packet in the order clinicians already read: enough data, then lows, then time in range, then the glucose curve.', 'p', gap=10)
check('Open <b>Care-team review</b>. Use <b>Notes</b> to write what you want to ask, as you think of it.', 'visit_notes')
check('If your clinic is used to another report, pick it from the <b>Report style</b> menu. The numbers stay the same.', 'visit_style')
check('Choose <b>Print or save PDF</b>, or <b>Email</b>. Email opens your own mail app with the PDF attached. You read it and you press send.', 'visit_pdf')
check('After the appointment, choose <b>Mark this visit done</b> so the next packet only shows new notes.', 'visit_done')
space(6)
para('Suggestions', 'h3', gap=4)
para('When LoopStack\'s measured readings point at a setting, or at how long a food takes to absorb, it shows the evidence and how confident it is. Click <b>Track</b> to watch it build over the days. <b>Nothing reaches Loop unless you review it and confirm it inside Loop yourself.</b> Safety limits (glucose safety limit, max basal, max bolus) are never suggested.', 'p', gap=10)
callout('<b>Decisions stay with you and your care team.</b> LoopStack gives you observations to talk about. It does not tell you what to dose and does not change your Loop on its own.', 'note')
space(4)
para('Your notes for the visit', 'h3', gap=4)
notes_box('notes_visit', 'Questions for my care team (stays in this file)', 120)

# ------------------------------------------------------------------ help
new_page('help', 'Something not working?')
para('Something not working?', 'h2', gap=10)
para('LoopStack was built first for one person, and it is new. Some of the setup assumes things that are not true on your Mac. When something breaks, it helps a lot to hear about it.', 'p', gap=10)
table([
    ['What you see', 'What to try'],
    ['"LoopStack can\'t be opened"', 'Step 2. Privacy &amp; Security, then Open Anyway.'],
    ['Nothing loads after connecting', 'Open the address in a browser. Check the token has the readable role and the address starts with https://.'],
    ['Numbers look different from Clarity or your clinic\'s report', 'LoopStack scores against your own bands (Settings, Your ranges). The care-team review uses the standard 70 to 180 bands.'],
    ['Glucose is in the wrong unit', 'Open Settings, then Glucose units, and pick mg/dL or mmol/L. If you don\'t see it, your download is older: build from source (step 1, B) for the newest.'],
    ['The build fails', 'Check Node is 20 or later (node -v) and that both npm install steps finished. Run npm run doctor and send the result.'],
    ['The widget is missing', 'It only appears in builds made on a Mac with Xcode and an Apple developer team set up for it. A normal build still works without it.'],
], [190, CW - 190])
space(12)
para('Tell me about it', 'h3', gap=6)
two_buttons(('Report a bug', URL_BUG), ('Suggest an idea', URL_IDEA))
button('See what others reported', URL_ISSUES)
space(4)
callout('<b>Before you send anything, leave out:</b> your Nightscout address, any token or key, your name, and screenshots that show your real glucose numbers. If a screenshot helps, crop it or use the sample patient. Say what you did, what you expected, and what happened instead.', 'stop')
para('<b>Mac or app version:</b> in LoopStack, open the <b>LoopStack</b> menu at the top left of your screen, then <b>About LoopStack</b>. For a build from source, run <font name="Courier">npm run doctor</font> in the LoopStack folder and paste what it prints. It has no personal data in it.', 'p', gap=6)

# ------------------------------------------------------------------ safety and privacy
new_page('safe', 'Safety and privacy')
para('Safety and privacy', 'h2', gap=10)
para('What LoopStack will and will not do', 'h3', gap=6)
table([
    ['It does', 'It never does'],
    ['Reads your Nightscout, read-only', 'Writes to your Nightscout, pump, pod or CGM'],
    ['Describes what happened: "Fridays 3 to 6pm ran low in 4 of 4 weeks"', 'Tells you what to dose or when to bolus'],
    ['Shows evidence and a confidence grade for a possible change', 'Changes a Loop setting on its own'],
    ['Lets you draft a change to your own Loop build, as a diff you review and confirm', 'Suggests safety limits (glucose safety limit, max basal, max bolus)'],
], [CW / 2, CW / 2])
space(12)
para('Where your data goes', 'h3', gap=6)
para('Everything stays on your Mac. LoopStack has no server and no account, and collects nothing. Your Nightscout token, GitHub token and API key are kept in the macOS keychain. The only things that leave your Mac are what you choose: reading your Nightscout, reading your GitHub fork, questions you send with your own API key, and emails you send yourself.', 'p', gap=10)
para('Not affiliated', 'h3', gap=4)
para('LoopStack is an independent project. It is not made by, endorsed by or affiliated with LoopKit, Tidepool, Dexcom, Insulet or Nightscout. It is free and open source under the MIT license.', 'p', gap=12)
rule()
para('<b>Links</b>', 'p', gap=4)
two_buttons(('Source code and releases', URL_REPO), ('Full how-to guide', URL_REPO + '/blob/main/HOW-TO-USE.md'))
footer()
c.showPage()
c.save()
print('wrote', OUT)
