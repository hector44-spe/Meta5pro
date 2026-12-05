# The 3 Core Fundamentals of AI Automation & Workflow Engineering
*A Practical, Developer-Centric Curriculum for n8n, Make, and Custom Agentic Systems*

---

## Course Overview & Architecture

Every AI automation workflow—regardless of whether it's built in **n8n**, **Make.com**, **LangChain**, or custom Node.js/Python microservices—is built on three immutable technical pillars:

```
[ EVENT SOURCE ]           [ TRANSFORMATION ENGINE ]             [ EXTERNAL ACTION / AI ]
   (Trigger)                     (Data Plumbing)                         (Resolution)
┌─────────────┐             ┌──────────────────────┐             ┌───────────────────────┐
│   Module 1: │  Incoming   │      Module 2:       │  Clean      │       Module 3:       │
│  Webhooks   │ ──────────> │      JSON Data       │ ──────────> │     HTTP Request      │
│  & Triggers │    JSON     │   Transformations    │  Payload    │      & REST APIs      │
└─────────────┘             └──────────────────────┘             └───────────────────────┘
                                                                             │
                                                                             ▼
                                                                  [ LLMs, CRMs, Databases ]
```

1. **Webhooks & Event Triggers**: How systems listen for events and start running instantly without burning compute polling.
2. **JSON Data Flow & Transformations**: How data moves between nodes, handles arrays vs. objects, and gets reshaped via expressions and JavaScript.
3. **HTTP Request Nodes & REST API Integration**: How automations authenticate, communicate with external services (LLMs, CRMs, DBs), handle rate limits, and post results.

---

## Module 1: Webhooks & Event-Driven Triggers (How Workflows Wake Up)

### 1.1 The Architectural Paradigm: Push vs. Pull
* **Polling (Pull):** Your workflow asks the server every 5 minutes: *"Is there new data? How about now? How about now?"*
  * *Disadvantages:* Wastes API rate limits, burns server compute, introduces 1–5 minute latency, and scales terribly.
* **Webhooks (Push):** The external service sends an HTTP request to your automation server the exact millisecond an event occurs.
  * *Advantages:* Zero latency, zero wasted requests when nothing happens, highly scalable.

```
Polling:  [n8n] ──(Every 5 min: "Any updates?")──> [Shopify/Stripe] (99% empty responses)
Webhook:  [Stripe] ──("Customer Paid $500!")──────> [n8n Webhook URL] (Instant execution)
```

### 1.2 Anatomy of an Incoming Webhook
A webhook is simply an incoming HTTP request sent to a public URL exposed by your automation engine.
* **HTTP Method:** Almost always `POST` (or `PUT`). A few services use `GET` for webhook challenge verification.
* **Headers:** Contains metadata about the request.
  * `Content-Type: application/json`
  * `User-Agent: Stripe/1.0 (+https://stripe.com/docs/webhooks)`
  * `X-Webhook-Secret` or `X-Signature-SHA256`: Cryptographic signature to prove authenticity.
* **Payload (Body):** The actual event data packaged in JSON.

```json
{
  "event": "lead.created",
  "timestamp": 1700000000,
  "data": {
    "lead_id": "lead_98213",
    "name": "Jane Doe",
    "email": "jane@acmecorp.com",
    "budget": 15000,
    "message": "We need an AI lead triage system for our sales team."
  }
}
```

### 1.3 Configuring Webhooks in n8n
When you drop a **Webhook** node into n8n:
1. **HTTP Method:** Select `POST`.
2. **Path:** e.g., `/lead-inbound` or `/telegram-bot`.
3. **Response Mode:**
   * **"Immediately" (Default 200 OK):** n8n replies with `{"message": "Workflow got started"}` instantly. Use this when the calling service (e.g., Stripe, Shopify) expects an acknowledgment within 3 seconds, or it will retry.
   * **"When Last Node Finishes":** The webhook waits until the entire workflow (including LLM processing) finishes and returns the final output to the caller. Use this when building APIs for your frontend or chatbots.
4. **The Test vs. Production Trap:**
   * **Test URL (`/webhook-test/...`):** Only active when you click **"Listen for test event"** inside the n8n UI. It catches one single payload so you can build and inspect nodes.
   * **Production URL (`/webhook/...`):** Only works when the workflow is toggled **ACTIVE** (top right switch). If you send a payload to the production URL while the workflow is inactive, it will return a `404 Not Found`.

### 1.4 Webhook Security & Verification
Never trust a raw, unverified webhook on the public internet. Anyone who finds the URL could flood your workflow and consume your LLM credits.

**Method A: Secret Token / Header Verification**
Configure your provider (or n8n Webhook node authentication setting) with a Header secret:
* Header: `X-API-KEY: my-secret-token-8931`
* In n8n, set **Authentication** to `Header Auth` or add an **IF Node** immediately after the webhook:
  `{{ $json.headers['x-api-key'] === 'my-secret-token-8931' }}`

**Method B: HMAC SHA-256 Signature (Stripe / GitHub style)**
Providers hash the payload with your shared secret and send it in a header (e.g., `stripe-signature`). In an n8n Code Node:
```javascript
const crypto = require('crypto');
const signature = $json.headers['x-signature-sha256'];
const secret = 'whsec_your_webhook_secret_here';
const rawBody = JSON.stringify($json.body);

const expectedSignature = crypto
  .createHmac('sha256', secret)
  .update(rawBody)
  .digest('hex');

if (signature !== expectedSignature) {
  throw new Error('Unauthorized: Invalid HMAC signature!');
}

return $input.all();
```

---

## Module 2: JSON Data Flow & Transformations (The Engine of Automation)

### 2.1 The n8n Item Architecture
The single most common hurdle for engineers entering n8n is understanding how it stores and loops over data.

In n8n, data is **always an array of objects**, where every object has a `json` key:
```json
[
  {
    "json": {
      "id": 1,
      "email": "user1@example.com"
    }
  },
  {
    "json": {
      "id": 2,
      "email": "user2@example.com"
    }
  }
]
```
* **Auto-Looping Behavior:** If a node receives an array with 5 items, downstream nodes (like an HTTP Request node) will execute **5 individual times**, once per item, automatically.
* **Aggregated Behavior:** If a node receives 1 item containing a nested array `{"json": {"users": [...]}}`, downstream nodes will execute **only once**.

### 2.2 Navigating JSON with Expressions
In n8n expressions, write JavaScript syntax wrapped in double curly braces: `{{ ... }}`.

| Goal | Expression Syntax |
| :--- | :--- |
| Access current node field | `{{ $json.body.data.email }}` |
| Fallback / Default value | `{{ $json.phone ?? "N/A" }}` |
| Access field from an earlier node | `{{ $('Webhook').item.json.body.lead_id }}` |
| String interpolation | `Lead: {{ $json.name }} (Email: {{ $json.email }})` |
| JavaScript inline methods | `{{ $json.email.toLowerCase().trim() }}` |
| Date formatting | `{{ DateTime.now().toFormat('yyyy-MM-dd') }}` |

### 2.3 Transforming Data: The Edit Fields (Set) Node vs. Code Node

#### The "Edit Fields" (Set) Node
Best for simple field mappings, renaming, and type casting without writing code:
* Mode: **Manual Mapping**
* Set `lead_email` $\rightarrow$ `{{ $json.body.user.email }}`
* Set `score` (Number) $\rightarrow$ `{{ Number($json.body.score) }}`

#### The Code Node (JavaScript / Python)
Used when data needs regex extraction, complex array manipulation, or conditional schema normalization.

**Example: Processing & Normalizing Dirty Inbound Leads**
```javascript
// n8n Code Node (Run Once for All Items)
const items = $input.all();
const cleanedLeads = [];

for (const item of items) {
  const raw = item.json.body || item.json;

  // Clean phone number (strip spaces, hyphens, parentheses)
  const rawPhone = raw.phone || '';
  const cleanPhone = rawPhone.replace(/[^0-9+]/g, '');

  // Extract first & last name
  const fullName = (raw.name || 'Anonymous').trim();
  const nameParts = fullName.split(' ');
  const firstName = nameParts[0];
  const lastName = nameParts.slice(1).join(' ') || '';

  // Determine budget tier
  const budget = Number(raw.budget) || 0;
  let priority = 'LOW';
  if (budget >= 10000) priority = 'HIGH';
  else if (budget >= 3000) priority = 'MEDIUM';

  cleanedLeads.push({
    json: {
      lead_id: raw.lead_id || `lead_${Date.now()}`,
      first_name: firstName,
      last_name: lastName,
      full_name: fullName,
      email: (raw.email || '').toLowerCase().trim(),
      phone: cleanPhone,
      budget: budget,
      priority: priority,
      raw_notes: raw.message || '',
      ingested_at: new Date().toISOString()
    }
  });
}

return cleanedLeads;
```

### 2.4 Splitting & Aggregating Arrays
* **Split Out (Item Lists Node):** Takes an object with an array like `{"orders": [{"id": 1}, {"id": 2}]}` and splits it into multiple distinct n8n items.
* **Aggregate (Item Lists Node):** Takes multiple items that flowed through your workflow and bundles them back into a single JSON array (e.g., preparing a batch insert for a database or a single digest email).

---

## Module 3: HTTP Request Nodes & REST API Integration (Connecting External Brains)

### 3.1 RESTful Communication Mechanics
The **HTTP Request Node** in n8n is the equivalent of `fetch()` or `axios`. It allows you to talk to any API on the internet.

* **GET:** Retrieve resources (Query parameters in the URL: `https://api.example.com/v1/leads?status=open&limit=50`).
* **POST:** Create new resources or invoke actions (Sending JSON in the body).
* **PUT / PATCH:** Update an existing resource (`PATCH` updates specific fields, `PUT` replaces the whole record).
* **DELETE:** Remove a record.

### 3.2 Authentication Models
1. **Bearer Token:** Passed in the `Authorization` header.
   * `Authorization: Bearer sk-proj-...`
2. **API Key in Header:**
   * `x-api-key: your_key_here`
3. **Basic Auth:**
   * `Authorization: Basic base64(username:password)`
4. **OAuth2:** n8n has built-in OAuth2 credential handlers that handle access token refreshing automatically.

### 3.3 Calling AI Models (OpenAI, Anthropic, Gemini) via Raw HTTP
While n8n has dedicated AI nodes ("OpenAI Model", "AI Agent"), professional automation engineers often use raw **HTTP Request** nodes for AI because:
* It supports any model immediately on Day 1 (no waiting for n8n UI updates).
* Complete control over headers, system prompts, token budgets, and JSON output schemas.

#### Practical Example: Structured JSON Extraction with OpenAI / Gemini
* **Method:** `POST`
* **URL:** `https://api.openai.com/v1/chat/completions`
* **Authentication:** Predefined Credential or Generic Header Auth:
  * Name: `Authorization`
  * Value: `Bearer {{ $vars.OPENAI_API_KEY }}`
* **Body Parameters (JSON):**
```json
{
  "model": "gpt-4o-mini",
  "temperature": 0.2,
  "response_format": { "type": "json_object" },
  "messages": [
    {
      "role": "system",
      "content": "You are a lead qualification specialist. Analyze the customer message and return JSON with keys: 'summary' (max 20 words), 'sentiment' ('positive'|'neutral'|'negative'), 'intent' ('buying'|'support'|'spam'), 'confidence' (float 0-1)."
    },
    {
      "role": "user",
      "content": "Customer: {{ $json.full_name }}. Budget: ${{ $json.budget }}. Message: {{ $json.raw_notes }}"
    }
  ]
}
```

#### Parsing the LLM Response in Downstream Nodes
OpenAI returns:
```json
{
  "choices": [
    {
      "message": {
        "content": "{\"summary\": \"Client needs AI lead triage for sales team.\", \"sentiment\": \"positive\", \"intent\": \"buying\", \"confidence\": 0.95}"
      }
    }
  ]
}
```
In your next node, parse the stringified JSON into real fields:
```javascript
// In a Code Node or Set Node expression:
const rawContent = $json.choices[0].message.content;
const parsedAI = JSON.parse(rawContent);

return {
  json: {
    ...$('Code - Clean Lead').item.json,
    ai_summary: parsedAI.summary,
    ai_sentiment: parsedAI.sentiment,
    ai_intent: parsedAI.intent,
    ai_confidence: parsedAI.confidence
  }
};
```

### 3.4 Production Hardening: Retries, Rate Limits & Error Handling
APIs fail in production. Here is how to prevent workflow crashes:
1. **Retry On Fail:**
   * In the HTTP Request Node Settings $\rightarrow$ enable **Retry On Fail**.
   * Max Tries: `3`
   * Wait Between Tries: `2000` ms (with exponential backoff).
2. **Continue On Fail (Graceful Degradation):**
   * Enable **Continue On Fail**. If the CRM or LLM endpoint drops a 500 error, the workflow continues to an **Error Handler / Slack Alert** branch instead of stopping dead.
3. **HTTP Status Code Validation:**
   * An HTTP node output includes `$response.statusCode`.
   * Check if `$response.statusCode === 200` before committing changes to databases.

---

## Capstone Architecture: End-to-End Enterprise Lead Qualifier

Here is how all 3 fundamentals link together in a complete production system:

```
[ Webhook Trigger ]  (Module 1: Ingests inbound form submission)
       │
       ▼
[ Code Node: JS ]    (Module 2: Sanitizes phone, formats names, checks budget)
       │
       ▼
[ HTTP Request: AI ] (Module 3: Calls GPT-4o-mini / Claude 3.5 to score intent)
       │
       ▼
[ Code: JSON Parse ] (Module 2: Deserializes LLM response into structured JSON keys)
       │
       ▼
[ IF Node: Priority ]
   ├── High Priority (Budget > $5k & Intent == 'buying')
   │      │
   │      ▼
   │   [ HTTP Request: Post to Slack/Telegram Sales Room ] (Module 3)
   │      │
   │      ▼
   │   [ HTTP Request: Create VIP Deal in CRM/Airtable ]   (Module 3)
   │
   └── Low Priority / Spam
          │
          ▼
       [ HTTP Request: Log to Google Sheets / Supabase ]  (Module 3)
```

---

## Hands-On Self-Evaluation Checklist
Before taking on client projects or enterprise automation contracts, make sure you can execute these 5 tasks independently:
- [ ] Configure an n8n Webhook node that accepts a POST payload and verify it using `curl.exe` from your terminal.
- [ ] Write an HMAC SHA-256 signature verification script inside a Code Node to reject unauthorized webhooks.
- [ ] Flatten a deeply nested JSON object (e.g., Stripe charge event) into a 1-level flat dictionary.
- [ ] Make an authenticated `POST` request to an external LLM using the HTTP Request Node with JSON mode enabled.
- [ ] Configure automated retries and branch routing based on HTTP status codes (`200` vs `429` vs `500`).
