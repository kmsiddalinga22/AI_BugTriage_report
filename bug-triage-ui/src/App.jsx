import { useState } from 'react'
import jsPDF from 'jspdf'

const SEVERITY_COLORS = {
  blocker:  { bg: '#fef2f2', border: '#fca5a5', text: '#991b1b', dot: '#ef4444' },
  critical: { bg: '#fff7ed', border: '#fdba74', text: '#9a3412', dot: '#f97316' },
  major:    { bg: '#fefce8', border: '#fde047', text: '#854d0e', dot: '#eab308' },
  minor:    { bg: '#eff6ff', border: '#93c5fd', text: '#1e40af', dot: '#3b82f6' },
  trivial:  { bg: '#f0fdf4', border: '#86efac', text: '#166534', dot: '#22c55e' },
}

const PRIORITY_COLORS = {
  p0: { bg: '#fef2f2', text: '#991b1b', border: '#fca5a5' },
  p1: { bg: '#fff7ed', text: '#9a3412', border: '#fdba74' },
  p2: { bg: '#fefce8', text: '#854d0e', border: '#fde047' },
  p3: { bg: '#eff6ff', text: '#1e40af', border: '#93c5fd' },
  p4: { bg: '#f0fdf4', text: '#166534', border: '#86efac' },
}

function parseTriageText(text) {
  if (!text) return null

  const extract = (pattern) => {
    const m = text.match(pattern)
    return m ? m[1].trim() : null
  }

  const severity  = extract(/SEVERITY[^\n:—–-]*[:\s—–-]+([^\n]+)/i)
  const priority  = extract(/PRIORITY[^\n:—–-]*[:\s—–-]+([^\n]+)/i)

  const impactMatch = text.match(/IMPACT_AREAS[^\n:—–-]*[:\s—–-]+([\s\S]*?)(?=\d+\.\s*ROOT_CAUSE|ROOT_CAUSE|$)/i)
  const impactAreas = impactMatch
    ? impactMatch[1].trim().split(/\n|,|;/).map(s => s.replace(/^[-•*\d.]\s*/, '').trim()).filter(Boolean)
    : []

  const rootCause     = extract(/ROOT_CAUSE_ANALYSIS[^\n:—–-]*[:\s—–-]+([\s\S]*?)(?=\d+\.\s*JUSTIFICATION|JUSTIFICATION|$)/i)
  const justification = extract(/JUSTIFICATION[^\n:—–-]*[:\s—–-]+([\s\S]*?)$/i)

  return { severity, priority, impactAreas, rootCause, justification, raw: text }
}

function SeverityBadge({ value }) {
  const key = value?.toLowerCase().replace(/[^a-z]/g, '')
  const c = SEVERITY_COLORS[key] || { bg: '#f9fafb', border: '#d1d5db', text: '#374151', dot: '#9ca3af' }
  return (
    <span className="badge" style={{ background: c.bg, border: `1.5px solid ${c.border}`, color: c.text }}>
      <span className="badge-dot" style={{ background: c.dot }} />
      {value || '—'}
    </span>
  )
}

function PriorityBadge({ value }) {
  const key = value?.toLowerCase().replace(/[^a-z0-9]/g, '')
  const c = PRIORITY_COLORS[key] || { bg: '#f9fafb', border: '#d1d5db', text: '#374151' }
  return (
    <span className="badge" style={{ background: c.bg, border: `1.5px solid ${c.border}`, color: c.text, fontWeight: 700 }}>
      {value || '—'}
    </span>
  )
}

function downloadPDF(issueKey, result) {
  const { severity, priority, impactAreas, rootCause, justification } = result
  const pdf  = new jsPDF('p', 'mm', 'a4')
  const M    = 14
  const PW   = 210
  const PH   = 297
  const CW   = PW - M * 2
  let y      = M

  const checkPage = (needed = 10) => {
    if (y + needed > PH - M) { pdf.addPage(); y = M }
  }

  const write = (text, size, style, color = [30, 30, 30], indent = 0) => {
    pdf.setFontSize(size)
    pdf.setFont('helvetica', style)
    pdf.setTextColor(...color)
    const lines = pdf.splitTextToSize(String(text || '—'), CW - indent)
    checkPage(lines.length * (size * 0.38 + 1))
    pdf.text(lines, M + indent, y)
    y += lines.length * (size * 0.38) + 2
  }

  // ── Header bar ──────────────────────────────────────────────────────
  pdf.setFillColor(79, 70, 229)
  pdf.rect(0, 0, PW, 40, 'F')
  pdf.setFontSize(20); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(255, 255, 255)
  pdf.text('AI Bug Triage Report', M, 17)
  pdf.setFontSize(9); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(199, 210, 254)
  pdf.text(`Issue: ${issueKey}   |   Generated: ${new Date().toLocaleString()}`, M, 26)
  pdf.text('Powered by Langflow + Groq', M, 33)
  y = 50

  // ── Severity & Priority row ──────────────────────────────────────────
  const half = CW / 2 - 3

  // Severity box
  pdf.setFillColor(254, 242, 242)
  pdf.roundedRect(M, y, half, 22, 3, 3, 'F')
  pdf.setDrawColor(252, 165, 165)
  pdf.roundedRect(M, y, half, 22, 3, 3, 'S')
  pdf.setFontSize(8); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(148, 163, 184)
  pdf.text('SEVERITY', M + 4, y + 7)
  pdf.setFontSize(13); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(153, 27, 27)
  pdf.text(severity || '—', M + 4, y + 17)

  // Priority box
  const px = M + half + 6
  pdf.setFillColor(255, 247, 237)
  pdf.roundedRect(px, y, half, 22, 3, 3, 'F')
  pdf.setDrawColor(253, 186, 116)
  pdf.roundedRect(px, y, half, 22, 3, 3, 'S')
  pdf.setFontSize(8); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(148, 163, 184)
  pdf.text('PRIORITY', px + 4, y + 7)
  pdf.setFontSize(13); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(154, 52, 18)
  pdf.text(priority || '—', px + 4, y + 17)

  y += 30

  // ── Impact Areas ────────────────────────────────────────────────────
  pdf.setFillColor(248, 250, 252)
  pdf.setDrawColor(226, 232, 240)
  checkPage(20 + impactAreas.length * 7)
  const iaStart = y
  pdf.setFontSize(8); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(148, 163, 184)
  pdf.text('IMPACT AREAS', M + 4, y + 7)
  y += 10
  if (impactAreas.length > 0) {
    pdf.setFontSize(10); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(51, 65, 85)
    for (const area of impactAreas) {
      pdf.text(`• ${area}`, M + 6, y + 4)
      y += 6
    }
  } else {
    pdf.setFontSize(10); pdf.setTextColor(148, 163, 184)
    pdf.text('—', M + 6, y + 4)
    y += 6
  }
  const iaEnd = y + 4
  pdf.setFillColor(248, 250, 252)
  pdf.roundedRect(M, iaStart, CW, iaEnd - iaStart, 3, 3, 'F')
  pdf.setDrawColor(226, 232, 240)
  pdf.roundedRect(M, iaStart, CW, iaEnd - iaStart, 3, 3, 'S')
  // Re-draw text over fill
  pdf.setFontSize(8); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(148, 163, 184)
  pdf.text('IMPACT AREAS', M + 4, iaStart + 7)
  let ty = iaStart + 10
  if (impactAreas.length > 0) {
    pdf.setFontSize(10); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(51, 65, 85)
    for (const area of impactAreas) { pdf.text(`• ${area}`, M + 6, ty + 4); ty += 6 }
  } else {
    pdf.setFontSize(10); pdf.setTextColor(148, 163, 184); pdf.text('—', M + 6, ty + 4)
  }
  y = iaEnd + 6

  // ── Root Cause Analysis ─────────────────────────────────────────────
  checkPage(16)
  pdf.setFillColor(248, 250, 252); pdf.setDrawColor(226, 232, 240)
  const rcLines  = pdf.splitTextToSize(rootCause || '—', CW - 8)
  const rcHeight = 12 + rcLines.length * 5.5
  pdf.roundedRect(M, y, CW, rcHeight, 3, 3, 'F')
  pdf.setDrawColor(99, 102, 241); pdf.setLineWidth(0.8)
  pdf.line(M, y, M, y + rcHeight)
  pdf.setLineWidth(0.2)
  pdf.setFontSize(8); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(148, 163, 184)
  pdf.text('ROOT CAUSE ANALYSIS', M + 4, y + 7)
  pdf.setFontSize(10); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(51, 65, 85)
  pdf.text(rcLines, M + 4, y + 13)
  y += rcHeight + 6

  // ── Justification ───────────────────────────────────────────────────
  checkPage(16)
  pdf.setFillColor(238, 242, 255); pdf.setDrawColor(199, 210, 254)
  const jLines  = pdf.splitTextToSize(justification || '—', CW - 8)
  const jHeight = 12 + jLines.length * 5.5
  pdf.roundedRect(M, y, CW, jHeight, 3, 3, 'F')
  pdf.setDrawColor(99, 102, 241); pdf.setLineWidth(0.8)
  pdf.line(M, y, M, y + jHeight)
  pdf.setLineWidth(0.2)
  pdf.setFontSize(8); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(99, 102, 241)
  pdf.text('JUSTIFICATION', M + 4, y + 7)
  pdf.setFontSize(10); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(51, 65, 85)
  pdf.text(jLines, M + 4, y + 13)
  y += jHeight + 6

  // ── Footer on every page ────────────────────────────────────────────
  const total = pdf.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    pdf.setPage(p)
    pdf.setFontSize(7.5); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(160, 160, 160)
    pdf.text(`AI Bug Triage Report  •  ${issueKey}  •  Page ${p} of ${total}`, M, PH - 6)
  }

  pdf.save(`bug-triage-${issueKey}-${new Date().toISOString().slice(0, 10)}.pdf`)
}

function TriageResult({ issueKey, result }) {
  const { severity, priority, impactAreas, rootCause, justification, raw } = result
  const [showRaw,    setShowRaw]    = useState(false)
  const [pdfLoading, setPdfLoading] = useState(false)

  const handleDownload = async () => {
    setPdfLoading(true)
    try { downloadPDF(issueKey, result) }
    finally { setPdfLoading(false) }
  }

  return (
    <div className="triage-result">
      <div className="result-header">
        <div className="result-header-left">
          <h2 className="result-title">Triage Report</h2>
          <span className="result-key">{issueKey}</span>
        </div>
        <div className="result-actions">
          <button className="raw-toggle" onClick={() => setShowRaw(v => !v)}>
            {showRaw ? 'Structured View' : 'Raw Output'}
          </button>
          <button className={`btn-pdf${pdfLoading ? ' loading' : ''}`} onClick={handleDownload} disabled={pdfLoading}>
            {pdfLoading ? <><span className="spinner" /> Generating…</> : '⬇ Download PDF'}
          </button>
        </div>
      </div>

      {showRaw ? (
        <pre className="raw-output">{raw}</pre>
      ) : (
        <div className="sections">
          <div className="section-row">
            <div className="section-card accent-red">
              <div className="section-label">SEVERITY</div>
              <SeverityBadge value={severity} />
            </div>
            <div className="section-card accent-orange">
              <div className="section-label">PRIORITY</div>
              <PriorityBadge value={priority} />
            </div>
          </div>

          <div className="section-card full">
            <div className="section-label">IMPACT AREAS</div>
            {impactAreas.length > 0 ? (
              <ul className="impact-list">
                {impactAreas.map((area, i) => (
                  <li key={i} className="impact-item"><span className="impact-dot" />{area}</li>
                ))}
              </ul>
            ) : <p className="empty-text">—</p>}
          </div>

          <div className="section-card full">
            <div className="section-label">ROOT CAUSE ANALYSIS</div>
            <p className="section-body">{rootCause || '—'}</p>
          </div>

          <div className="section-card full accent-blue">
            <div className="section-label">JUSTIFICATION</div>
            <p className="section-body">{justification || '—'}</p>
          </div>
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [issueKey, setIssueKey] = useState('')
  const [loading, setLoading]   = useState(false)
  const [result, setResult]     = useState(null)
  const [error, setError]       = useState(null)

  const runTriage = async () => {
    if (!issueKey.trim()) { setError('Issue key is required (e.g. SCRUM-5)'); return }
    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const res  = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issue_key: issueKey.trim() })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `Server error ${res.status}`)
      if (!data.text) throw new Error('No triage output received from Langflow.')
      setResult(parseTriageText(data.text))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <div className="header-left">
            <div className="logo">🐛</div>
            <div>
              <h1 className="app-title">AI Bug Triage</h1>
              <p className="app-subtitle">Powered by Langflow + Groq</p>
            </div>
          </div>
          <div className="flow-badge">Flow: 3f5caccd…</div>
        </div>
      </header>

      <main className="main">
        <div className="left-panel">
          <section className="card">
            <h2 className="card-title">Enter Issue Key</h2>
            <div className="input-row">
              <input
                className="issue-input"
                type="text"
                placeholder="e.g. SCRUM-5"
                value={issueKey}
                onChange={(e) => setIssueKey(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === 'Enter' && runTriage()}
              />
              <button className={`run-btn ${loading ? 'loading' : ''}`} onClick={runTriage} disabled={loading}>
                {loading ? <><span className="spinner" /> Analyzing…</> : 'Run Triage ▶'}
              </button>
            </div>
            {error && <div className="error-box">⚠️ {error}</div>}
          </section>
        </div>

        <div className="right-panel">
          {loading && (
            <div className="loading-state">
              <div className="loading-spinner" />
              <p className="loading-text">Fetching Jira issue and running AI triage…</p>
              <p className="loading-sub">This may take 5–15 seconds</p>
            </div>
          )}
          {!loading && !result && (
            <div className="empty-state">
              <div className="empty-icon">🔍</div>
              <h3 className="empty-title">No triage yet</h3>
              <p className="empty-desc">Enter a Jira issue key and click <strong>Run Triage</strong>.</p>
            </div>
          )}
          {!loading && result && <TriageResult issueKey={issueKey} result={result} />}
        </div>
      </main>
    </div>
  )
}
