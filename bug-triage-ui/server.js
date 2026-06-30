import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 3006

app.use(cors())
app.use(express.json({ limit: '5mb' }))

const LANGFLOW_BASE    = process.env.LANGFLOW_BASE    || 'http://localhost:7860'
const FLOW_ID          = process.env.FLOW_ID          || '3f5caccd-0995-4e88-a3f4-f48badd23f93'
const LANGFLOW_API_KEY = process.env.LANGFLOW_API_KEY || ''
const JIRA_EMAIL       = process.env.JIRA_EMAIL       || ''
const JIRA_API_TOKEN   = process.env.JIRA_API_TOKEN   || ''

// Build Jira Basic auth header from .env credentials
const jiraAuthHeader = JIRA_EMAIL && JIRA_API_TOKEN
  ? `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64')}`
  : ''

app.post('/api/triage', async (req, res) => {
  const { issue_key } = req.body
  if (!issue_key) return res.status(400).json({ error: 'issue_key is required' })

  const session_id = `triage-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  const headers = { 'Content-Type': 'application/json' }
  if (LANGFLOW_API_KEY) headers['x-api-key'] = LANGFLOW_API_KEY

  // Pass Jira auth as a tweak so the API Request component uses .env credentials
  const tweaks = jiraAuthHeader
    ? {
        'APIRequest-93WTi': {
          headers: [
            { key: 'Authorization', value: jiraAuthHeader },
            { key: 'Accept',        value: 'application/json' }
          ]
        }
      }
    : {}

  try {
    const upstream = await fetch(
      `${LANGFLOW_BASE}/api/v1/run/${FLOW_ID}?stream=false`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          output_type: 'chat',
          input_type:  'chat',
          session_id,
          input_value: issue_key,
          tweaks,
        }),
      }
    )

    if (!upstream.ok) {
      const errText = await upstream.text()
      return res.status(upstream.status).json({ error: `Langflow error ${upstream.status}: ${errText.slice(0, 300)}` })
    }

    const data = await upstream.json()
    const text = data?.outputs?.[0]?.outputs?.[0]?.results?.message?.text || ''

    res.json({ text })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.listen(PORT, () => {
  console.log(`Backend  → http://localhost:${PORT}`)
  console.log(`Flow ID  → ${FLOW_ID}`)
  console.log(`Langflow → ${LANGFLOW_BASE}`)
  console.log(`Jira     → ${process.env.JIRA_BASE_URL} (${JIRA_EMAIL})`)
})
