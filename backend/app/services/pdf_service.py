import base64
import csv
import io
import json
import os
from datetime import datetime
from pathlib import Path
from typing import Any

from jinja2 import Environment, select_autoescape
from motor.motor_asyncio import AsyncIOMotorDatabase
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

from app.config import get_settings
from app.services.file_service import read_private_upload_bytes
from app.services.time_service import format_ist, utcnow

ASSETS_DIR = Path(__file__).resolve().parent.parent / "assets"
FONTS_DIR = ASSETS_DIR / "fonts"
PDF_FONT_STACK = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif'


def _font_face_css() -> str:
    specs = [
        ("Noto Sans", 400, "NotoSans-Regular.ttf"),
        ("Noto Sans", 700, "NotoSans-Bold.ttf"),
        ("Noto Sans Devanagari", 400, "NotoSansDevanagari-Regular.ttf"),
        ("Noto Sans Devanagari", 700, "NotoSansDevanagari-Bold.ttf"),
        ("Noto Sans Kannada", 400, "NotoSansKannada-Regular.ttf"),
        ("Noto Sans Kannada", 700, "NotoSansKannada-Bold.ttf"),
    ]
    rules = []
    for family, weight, filename in specs:
        fpath = (FONTS_DIR / filename).resolve()
        if fpath.is_file():
            rules.append(
                f"@font-face {{\n"
                f'  font-family: "{family}";\n'
                f'  src: url("{fpath.as_uri()}") format("truetype");\n'
                f"  font-weight: {weight};\n"
                f"  font-style: normal;\n"
                f"}}"
            )
    return "\n".join(rules)


def _ensure_weasyprint():
    settings = get_settings()
    if settings.WEASYPRINT_DLL_DIRECTORIES and os.path.isdir(settings.WEASYPRINT_DLL_DIRECTORIES):
        os.environ["WEASYPRINT_DLL_DIRECTORIES"] = settings.WEASYPRINT_DLL_DIRECTORIES
        if hasattr(os, "add_dll_directory"):
            try:
                os.add_dll_directory(settings.WEASYPRINT_DLL_DIRECTORIES)
            except Exception:
                pass
    import weasyprint
    return weasyprint


def _logo_data_uri() -> str:
    logo_path = ASSETS_DIR / "ngo_logo.svg"
    if not logo_path.is_file():
        return ""
    b64 = base64.b64encode(logo_path.read_bytes()).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


async def load_avatar_data_uri(db: AsyncIOMotorDatabase, user_doc: dict) -> str:
    photo = user_doc.get("photo_file")
    if not photo:
        return ""
    try:
        raw = await read_private_upload_bytes(db, photo)
        b64 = base64.b64encode(raw).decode("ascii")
        return f"data:{photo.get('mime_type', 'image/png')};base64,{b64}"
    except Exception:
        return ""


_jinja = Environment(autoescape=select_autoescape(["html", "xml"]))

BASE_SHELL = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  {{ font_face_css | safe }}
  @page {
    size: {{ page_size | default("A4 portrait") }};
    margin: 22mm 14mm 18mm 14mm;
    @top-left {
      content: "SevaConnect NGO Foundation • सेवाकनेक्ट";
      font-family: "Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif;
      font-size: 8.5pt;
      color: #0f766e;
      font-weight: bold;
    }
    @top-right {
      content: "{{ doc_title }}";
      font-family: "Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif;
      font-size: 8.5pt;
      color: #475569;
    }
    @bottom-left {
      content: "Generated {{ generated_at }}";
      font-family: "Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif;
      font-size: 8pt;
      color: #64748b;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-family: "Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif;
      font-size: 8pt;
      color: #64748b;
    }
  }
  * { box-sizing: border-box; }
  body {
    font-family: "Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif;
    font-size: 10pt;
    color: #0f172a;
    line-height: 1.45;
    margin: 0;
  }
  svg, svg text {
    font-family: "Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif;
  }
  .header-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 2px solid #0f766e;
    padding-bottom: 10px;
    margin-bottom: 16px;
  }
  .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .brand img { width: 38px; height: 38px; flex-shrink: 0; }
  .brand-title { font-size: 14pt; font-weight: bold; color: #0f766e; }
  .brand-sub { font-size: 8.5pt; color: #475569; }
  .meta-right { text-align: right; font-size: 8.5pt; color: #475569; flex-shrink: 0; }
  h1 { font-size: 15pt; margin: 0 0 6px 0; color: #0f172a; }
  h2 { font-size: 11.5pt; margin: 16px 0 8px 0; color: #0f766e; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    font-size: 9pt;
    table-layout: fixed;
    word-wrap: break-word;
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td {
    border: 1px solid #cbd5e1;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
    overflow-wrap: anywhere;
  }
  th { background: #f0fdfa; color: #115e59; font-weight: bold; }
  tr:nth-child(even) td { background: #f8fafc; }
  .kpi-row { display: flex; align-items: stretch; gap: 10px; margin: 12px 0; }
  .kpi { flex: 1; min-width: 0; border: 1px solid #99f6e4; background: #f0fdfa; border-radius: 6px; padding: 10px; }
  .kpi-label { font-size: 8pt; color: #475569; text-transform: uppercase; }
  .kpi-val { font-size: 15pt; font-weight: bold; color: #0f766e; margin-top: 2px; }
  .badge { display: inline-block; padding: 2px 7px; border-radius: 99px; font-size: 8pt; background: #ccfbf1; color: #115e59; font-weight: bold; }
  .page-break { page-break-after: always; }
  .id-card {
    border: 2px solid #0f766e;
    border-radius: 10px;
    padding: 14px;
    margin-bottom: 14px;
    break-inside: avoid;
    background: #ffffff;
  }
  .id-grid { display: flex; gap: 14px; align-items: center; margin-top: 10px; }
  .avatar-box { width: 64px; height: 64px; border-radius: 8px; border: 1px solid #cbd5e1; object-fit: cover; background: #f0fdfa; text-align: center; line-height: 64px; font-weight: bold; font-size: 20pt; color: #0f766e; flex-shrink: 0; }
  .cert-frame {
    border: 4px double #0f766e;
    border-radius: 12px;
    padding: 28px;
    text-align: center;
    background: #ffffff;
  }
</style>
</head>
<body>
  {{ body_html | safe }}
</body>
</html>
"""


def _render_pdf(doc_title: str, inner_template_str: str, context: dict[str, Any], page_size: str = "A4 portrait") -> bytes:
    weasyprint = _ensure_weasyprint()
    from weasyprint.text.fonts import FontConfiguration

    font_config = FontConfiguration()
    generated_at = format_ist(utcnow())
    ctx = {
        **context,
        "logo_uri": _logo_data_uri(),
        "font_face_css": _font_face_css(),
        "doc_title": doc_title,
        "generated_at": generated_at,
        "page_size": page_size,
    }
    body_html = _jinja.from_string(inner_template_str).render(**ctx)
    full_html = _jinja.from_string(BASE_SHELL).render(**ctx, body_html=body_html)
    return weasyprint.HTML(string=full_html).write_pdf(font_config=font_config)


HEADER_BLOCK = """
<div class="header-banner">
  <div class="brand">
    {% if logo_uri %}<img src="{{ logo_uri }}" alt="Logo" />{% endif %}
    <div>
      <div class="brand-title">SevaConnect Foundation • सेवाकनेक्ट</div>
      <div class="brand-sub">Volunteer &amp; Community Impact Management</div>
    </div>
  </div>
  <div class="meta-right">
    <div><strong>{{ doc_title }}</strong></div>
    <div>Date: {{ generated_at }}</div>
  </div>
</div>
"""


def render_volunteer_id_cards_pdf(cards: list[dict[str, Any]]) -> bytes:
    tpl = HEADER_BLOCK + """
    {% for c in cards %}
    <div class="id-card">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:6px;">
        <div style="font-weight:bold;color:#0f766e;">VOLUNTEER ID CARD • स्वयंसेवक पहचान पत्र</div>
        <span class="badge">{{ c.status | upper }}</span>
      </div>
      <div class="id-grid">
        {% if c.avatar_uri %}
          <img src="{{ c.avatar_uri }}" class="avatar-box" />
        {% else %}
          <div class="avatar-box">{{ c.initials }}</div>
        {% endif %}
        <div style="flex:1;font-size:9.2pt;">
          <div style="font-size:12pt;font-weight:bold;">{{ c.full_name }}</div>
          <div style="color:#475569;">ID: {{ c.id }} • {{ c.city }}</div>
          <div><strong>Phone:</strong> {{ c.phone or "—" }}</div>
          <div><strong>Skills:</strong> {{ c.skills_text or "General" }}</div>
          <div><strong>Emergency:</strong> {{ c.emergency_text or "—" }}</div>
          <div style="color:#0f766e;font-size:8.5pt;margin-top:2px;">QR v{{ c.qr_version }} • Valid until {{ c.expires_date }}</div>
        </div>
        <img src="{{ c.qr_uri }}" style="width:105px;height:105px;border:1px solid #cbd5e1;padding:3px;background:#fff;" />
      </div>
    </div>
    {% if loop.index % 3 == 0 and not loop.last %}<div class="page-break"></div>{% endif %}
    {% endfor %}
    """
    return _render_pdf("Volunteer ID Card", tpl, {"cards": cards})


def render_certificates_pdf(certs: list[dict[str, Any]]) -> bytes:
    tpl = """
    {% for c in certs %}
    <div class="cert-frame">
      {% if logo_uri %}<img src="{{ logo_uri }}" style="width:52px;height:52px;margin-bottom:8px;" />{% endif %}
      <div style="font-size:11pt;color:#0f766e;font-weight:bold;letter-spacing:1px;">SEVACONNECT FOUNDATION • सेवाकनेक्ट</div>
      <h1 style="font-size:20pt;color:#0f172a;margin:10px 0 4px 0;">Certificate of Volunteer Service</h1>
      <div style="font-size:13pt;color:#0f766e;font-weight:bold;margin-bottom:14px;">स्वयंसेवक सेवा प्रमाणपत्र</div>
      <p style="font-size:11pt;margin:10px 0;">
        This is proudly awarded to<br/>
        <strong style="font-size:16pt;color:#0f766e;">{{ c.volunteer_name }}</strong>
      </p>
      <p style="font-size:10.5pt;max-width:500px;margin:10px auto;">
        in recognition of dedicated community service during <strong>{{ c.event_title }}</strong>
        ({{ c.cause }}) held at <strong>{{ c.city }}</strong> on <strong>{{ c.event_date }}</strong>,
        contributing <strong>{{ c.hours }} verified hour(s)</strong>.
      </p>
      <p style="font-size:9.5pt;color:#334155;">
        यह प्रमाणित किया जाता है कि <strong>{{ c.volunteer_name }}</strong> ने इस अभियान में सक्रिय रूप से
        <strong>{{ c.hours }} घंटे</strong> की निःस्वार्थ सेवा प्रदान की।
      </p>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:26px;text-align:left;font-size:8.5pt;">
        <div>
          <div style="border-top:1px solid #475569;width:160px;padding-top:4px;">Program Director, SevaConnect</div>
          <div style="color:#64748b;">Issued: {{ generated_at }}</div>
        </div>
        <div style="text-align:center;">
          <img src="{{ c.qr_uri }}" style="width:74px;height:74px;border:1px solid #cbd5e1;padding:2px;" />
          <div style="font-size:7.5pt;color:#64748b;">Ref: {{ c.ref_code }}</div>
        </div>
      </div>
    </div>
    {% if not loop.last %}<div class="page-break"></div>{% endif %}
    {% endfor %}
    """
    return _render_pdf("Participation Certificate", tpl, {"certs": certs}, page_size="A4 landscape")


def render_hours_summary_pdf(volunteer: dict, rows: list[dict], total_hours: float) -> bytes:
    tpl = HEADER_BLOCK + """
    <h1>Volunteer Service &amp; Hours Record • सेवा घंटे विवरण</h1>
    <p><strong>Volunteer:</strong> {{ volunteer.full_name }} ({{ volunteer.email }}) • <strong>City:</strong> {{ volunteer.city }}</p>
    <div class="kpi-row">
      <div class="kpi"><div class="kpi-label">Total Verified Hours</div><div class="kpi-val">{{ total_hours }} hrs</div></div>
      <div class="kpi"><div class="kpi-label">Logged Sessions</div><div class="kpi-val">{{ rows | length }}</div></div>
    </div>
    <table>
      <thead><tr><th>Event</th><th>Check-In</th><th>Check-Out</th><th>Method</th><th>Status</th><th>Hours</th></tr></thead>
      <tbody>
        {% for r in rows %}
        <tr>
          <td>{{ r.event_title }}</td>
          <td>{{ r.check_in }}</td>
          <td>{{ r.check_out }}</td>
          <td>{{ r.method }}</td>
          <td><span class="badge">{{ r.approval_status }}</span></td>
          <td><strong>{{ r.hours }}</strong></td>
        </tr>
        {% endfor %}
      </tbody>
    </table>
    """
    return _render_pdf("Service Hours Record", tpl, {"volunteer": volunteer, "rows": rows, "total_hours": total_hours})


def render_shift_schedule_pdf(volunteer: dict, rows: list[dict]) -> bytes:
    tpl = HEADER_BLOCK + """
    <h1>Personal Shift Schedule • मेरी शिफ्ट समय-सारणी</h1>
    <p><strong>Volunteer:</strong> {{ volunteer.full_name }} • <strong>City:</strong> {{ volunteer.city }}</p>
    <table>
      <thead><tr><th>Event</th><th>Shift</th><th>Start</th><th>End</th><th>Venue</th></tr></thead>
      <tbody>
        {% for r in rows %}
        <tr>
          <td><strong>{{ r.event_title }}</strong></td>
          <td>{{ r.shift_title }}</td>
          <td>{{ r.start }}</td>
          <td>{{ r.end }}</td>
          <td>{{ r.venue }}</td>
        </tr>
        {% endfor %}
      </tbody>
    </table>
    """
    return _render_pdf("Personal Shift Schedule", tpl, {"volunteer": volunteer, "rows": rows})


def render_volunteer_directory_pdf(volunteers: list[dict], filters_desc: str) -> bytes:
    tpl = HEADER_BLOCK + """
    <h1>NGO Volunteer Directory</h1>
    <p style="font-size:9pt;color:#475569;">Filter: {{ filters_desc }} • Total: {{ volunteers | length }}</p>
    <table>
      <thead><tr><th>Name</th><th>Email &amp; Phone</th><th>City</th><th>Skills</th><th>Status</th><th>BG Check</th><th>Hours</th></tr></thead>
      <tbody>
        {% for v in volunteers %}
        <tr>
          <td><strong>{{ v.full_name }}</strong></td>
          <td>{{ v.email }}<br/>{{ v.phone }}</td>
          <td>{{ v.city }} ({{ v.pincode }})</td>
          <td>{{ v.skills | join(", ") }}</td>
          <td>{{ v.status }}</td>
          <td>{{ v.background_check_status }}</td>
          <td>{{ v.total_verified_hours }}</td>
        </tr>
        {% endfor %}
      </tbody>
    </table>
    """
    return _render_pdf("Volunteer Directory", tpl, {"volunteers": volunteers, "filters_desc": filters_desc})


def render_volunteer_profile_pdf(volunteer: dict, rows: list[dict]) -> bytes:
    tpl = HEADER_BLOCK + """
    <h1>Volunteer Profile Report</h1>
    <div class="kpi-row">
      <div class="kpi"><div class="kpi-label">Name</div><div class="kpi-val" style="font-size:12pt;">{{ v.full_name }}</div></div>
      <div class="kpi"><div class="kpi-label">Status</div><div class="kpi-val" style="font-size:12pt;">{{ v.status | upper }}</div></div>
      <div class="kpi"><div class="kpi-label">Verified Hours</div><div class="kpi-val">{{ v.total_verified_hours }} hrs</div></div>
    </div>
    <table>
      <tbody>
        <tr><th>Email</th><td>{{ v.email }}</td><th>Phone</th><td>{{ v.phone }}</td></tr>
        <tr><th>Address</th><td>{{ v.address }}, {{ v.city }} ({{ v.pincode }})</td><th>Background Check</th><td>{{ v.background_check_status }}</td></tr>
        <tr><th>Skills</th><td>{{ v.skills | join(", ") }}</td><th>Languages</th><td>{{ v.languages | join(", ") }}</td></tr>
        <tr><th>Emergency Contact</th><td colspan="3">{{ v.emergency_contact.name }} ({{ v.emergency_contact.relation }}) — {{ v.emergency_contact.phone }}</td></tr>
      </tbody>
    </table>
    <h2>Attendance History</h2>
    <table>
      <thead><tr><th>Event</th><th>Check-In</th><th>Hours</th><th>Status</th></tr></thead>
      <tbody>
        {% for r in rows %}
        <tr><td>{{ r.event_title }}</td><td>{{ r.check_in }}</td><td>{{ r.hours }}</td><td>{{ r.approval_status }}</td></tr>
        {% endfor %}
      </tbody>
    </table>
    """
    return _render_pdf("Volunteer Profile", tpl, {"v": volunteer, "rows": rows})


def render_event_attendance_sheet_pdf(event: dict, roster: list[dict], event_qr_uri: str) -> bytes:
    tpl = HEADER_BLOCK + """
    <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;">
      <div>
        <h1>Event Attendance Sign-In Sheet • उपस्थिति पत्रक</h1>
        <div style="font-size:11pt;font-weight:bold;color:#0f766e;">{{ event.title }}</div>
        <div style="font-size:9pt;color:#475569;">{{ event.address }}, {{ event.city }} • {{ event.start_str }}</div>
      </div>
      <div style="text-align:center;">
        <img src="{{ event_qr_uri }}" style="width:92px;height:92px;border:1px solid #cbd5e1;padding:2px;" />
        <div style="font-size:7.5pt;color:#475569;">Event Self Check-In QR</div>
      </div>
    </div>
    <table>
      <thead><tr><th>#</th><th>Volunteer Name</th><th>Phone</th><th>Approved Status</th><th>Check-In</th><th>Check-Out</th><th>Signature</th></tr></thead>
      <tbody>
        {% for r in roster %}
        <tr>
          <td>{{ loop.index }}</td>
          <td><strong>{{ r.full_name }}</strong><br/><span style="font-size:8pt;color:#64748b;">{{ r.email }}</span></td>
          <td>{{ r.phone }}</td>
          <td>{{ r.app_status }}</td>
          <td style="width:70px;"></td>
          <td style="width:70px;"></td>
          <td style="width:90px;"></td>
        </tr>
        {% endfor %}
      </tbody>
    </table>
    """
    return _render_pdf("Event Attendance Sheet", tpl, {"event": event, "roster": roster, "event_qr_uri": event_qr_uri})


def render_admin_hours_report_pdf(rows: list[dict], total_hours: float, filters_desc: str) -> bytes:
    tpl = HEADER_BLOCK + """
    <h1>Hours &amp; Attendance Report</h1>
    <p style="font-size:9pt;color:#475569;">Filters: {{ filters_desc }}</p>
    <div class="kpi-row">
      <div class="kpi"><div class="kpi-label">Total Logged Hours</div><div class="kpi-val">{{ total_hours }} hrs</div></div>
      <div class="kpi"><div class="kpi-label">Records</div><div class="kpi-val">{{ rows | length }}</div></div>
    </div>
    <table>
      <thead><tr><th>Volunteer</th><th>Event</th><th>Check-In</th><th>Method</th><th>Status</th><th>Hours</th></tr></thead>
      <tbody>
        {% for r in rows %}
        <tr>
          <td>{{ r.volunteer_name }}</td>
          <td>{{ r.event_title }}</td>
          <td>{{ r.check_in }}</td>
          <td>{{ r.method }}</td>
          <td>{{ r.approval_status }}</td>
          <td><strong>{{ r.hours }}</strong></td>
        </tr>
        {% endfor %}
      </tbody>
    </table>
    """
    return _render_pdf("Hours & Attendance Report", tpl, {"rows": rows, "total_hours": total_hours, "filters_desc": filters_desc})


def render_impact_report_pdf(summary: dict, cause_rows: list[dict], top_volunteers: list[dict], period_label: str) -> bytes:
    tpl = HEADER_BLOCK + """
    <h1>{{ period_label }} Impact &amp; Donor Report • प्रभाव रिपोर्ट</h1>
    <div class="kpi-row">
      <div class="kpi"><div class="kpi-label">Approved Volunteers</div><div class="kpi-val">{{ summary.approved_volunteers }}</div></div>
      <div class="kpi"><div class="kpi-label">Total Events</div><div class="kpi-val">{{ summary.total_events }}</div></div>
      <div class="kpi"><div class="kpi-label">Verified Hours</div><div class="kpi-val">{{ summary.total_hours }}</div></div>
      <div class="kpi"><div class="kpi-label">Est. Value (₹300/hr)</div><div class="kpi-val">₹{{ summary.estimated_value }}</div></div>
    </div>
    <h2>Impact Breakdown by Cause</h2>
    <svg width="100%" height="{{ cause_rows|length * 28 + 14 }}" xmlns="http://www.w3.org/2000/svg">
      {% for c in cause_rows %}
      <text x="0" y="{{ loop.index0 * 28 + 18 }}" font-size="10" font-family='"Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif' fill="#0f172a">{{ c.cause }}</text>
      <rect x="135" y="{{ loop.index0 * 28 + 6 }}" width="{{ c.bar_width }}" height="16" rx="4" fill="#0f766e" />
      <text x="{{ 142 + c.bar_width }}" y="{{ loop.index0 * 28 + 18 }}" font-size="9.5" font-family='"Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif' fill="#475569">{{ c.hours }} hrs ({{ c.events }} events)</text>
      {% endfor %}
    </svg>
    <h2>Top Volunteers</h2>
    <table>
      <thead><tr><th>Rank</th><th>Volunteer</th><th>City</th><th>Verified Hours</th><th>Events</th></tr></thead>
      <tbody>
        {% for v in top_volunteers %}
        <tr><td>#{{ loop.index }}</td><td>{{ v.full_name }}</td><td>{{ v.city }}</td><td><strong>{{ v.total_verified_hours }}</strong></td><td>{{ v.events_completed }}</td></tr>
        {% endfor %}
      </tbody>
    </table>
    """
    return _render_pdf(
        f"{period_label} Impact Report",
        tpl,
        {
            "summary": summary,
            "cause_rows": cause_rows,
            "top_volunteers": top_volunteers,
            "period_label": period_label,
        },
    )


def render_audit_logs_pdf(logs: list[dict], filters_desc: str) -> bytes:
    """Render immutable audit trail entries (including before/after snapshots) to PDF."""
    rows: list[dict[str, str]] = []
    for entry in logs:
        ts = entry.get("created_at")
        if isinstance(ts, datetime):
            ts_str = format_ist(ts)
        else:
            ts_str = str(ts or "—")

        actor_role = entry.get("actor_role") or "system"
        actor_id = entry.get("actor_id") or "—"
        actor_str = f"{actor_role}: {actor_id}"

        res_type = entry.get("resource_type") or "—"
        res_id = entry.get("resource_id") or ""
        resource_str = f"{res_type} ({res_id})" if res_id else res_type

        parts: list[str] = []
        if entry.get("before_value") is not None or entry.get("after_value") is not None:
            before_json = json.dumps(entry.get("before_value"), default=str, ensure_ascii=False)
            after_json = json.dumps(entry.get("after_value"), default=str, ensure_ascii=False)
            parts.append(f"Before: {before_json} -> After: {after_json}")
        details = entry.get("details")
        if details:
            parts.append(f"Details: {json.dumps(details, default=str, ensure_ascii=False)}")
        if entry.get("ip_address"):
            parts.append(f"IP: {entry['ip_address']}")

        rows.append(
            {
                "timestamp": ts_str,
                "actor": actor_str,
                "action": str(entry.get("action") or "—"),
                "resource": resource_str,
                "changes": " | ".join(parts) if parts else "—",
            }
        )

    tpl = HEADER_BLOCK + """
    <h1>System Audit Logs • ऑडिट लॉग रिपोर्ट</h1>
    <p style="font-size:9pt;color:#475569;">Filters: {{ filters_desc or "All" }} • Entries: {{ rows | length }}</p>
    <table>
      <thead>
        <tr>
          <th style="width:18%;">Timestamp (IST)</th>
          <th style="width:16%;">Actor</th>
          <th style="width:16%;">Action</th>
          <th style="width:16%;">Resource</th>
          <th style="width:34%;">Details / Before &amp; After</th>
        </tr>
      </thead>
      <tbody>
        {% for r in rows %}
        <tr>
          <td>{{ r.timestamp }}</td>
          <td>{{ r.actor }}</td>
          <td><strong>{{ r.action }}</strong></td>
          <td>{{ r.resource }}</td>
          <td>{{ r.changes }}</td>
        </tr>
        {% else %}
        <tr><td colspan="5" style="text-align:center;color:#64748b;">No audit logs matched the selected filters.</td></tr>
        {% endfor %}
      </tbody>
    </table>
    """
    return _render_pdf(
        "Audit Logs Report",
        tpl,
        {"rows": rows, "filters_desc": filters_desc},
        page_size="A4 landscape",
    )


def build_csv_bytes(headers: list[str], rows: list[list[Any]]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for r in rows:
        writer.writerow(r)
    return buf.getvalue().encode("utf-8-sig")


def build_xlsx_bytes(sheet_title: str, headers: list[str], rows: list[list[Any]]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = sheet_title[:31]
    ws.append(headers)
    header_fill = PatternFill("solid", fgColor="0F766E")
    header_font = Font(bold=True, color="FFFFFF")
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
    for r in rows:
        ws.append(r)
    for col in ws.columns:
        max_len = max((len(str(c.value or "")) for c in col), default=10)
        ws.column_dimensions[col[0].column_letter].width = min(max_len + 4, 48)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
