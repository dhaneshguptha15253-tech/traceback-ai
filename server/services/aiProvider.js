const config = require('../config/env');

function extractJsonObject(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty AI response');
  }
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      return JSON.parse(fenceMatch[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('AI response did not contain valid JSON');
  }
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenRouter({ systemPrompt, userPrompt, image, temperature = 0.2 }) {
  if (!config.openRouterApiKey) {
    const err = new Error('OPENROUTER_API_KEY is not configured');
    err.code = 'MISSING_KEY';
    throw err;
  }

  const userContent = image
    ? [
        { type: 'text', text: userPrompt },
        {
          type: 'image_url',
          image_url: {
            url: `data:${image.mimeType};base64,${image.base64}`,
          },
        },
      ]
    : userPrompt;

  const payload = {
    model: config.openRouterModel,
    temperature,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
  };

  const response = await fetchWithTimeout(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.openRouterApiKey}`,
        'HTTP-Referer': config.clientOrigin || 'http://localhost:5000',
        'X-Title': 'TRACEBACK AI',
      },
      body: JSON.stringify(payload),
    },
    config.aiTimeoutMs
  );

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    const err = new Error(`OpenRouter HTTP ${response.status}: ${bodyText.slice(0, 200)}`);
    err.status = response.status;
    err.code = response.status === 429 ? 'QUOTA_EXCEEDED' : 'PROVIDER_ERROR';
    throw err;
  }

  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  const parsed = extractJsonObject(text);
  return {
    provider: 'openrouter',
    model: config.openRouterModel,
    data: parsed,
  };
}

async function callGemini({ systemPrompt, userPrompt, image, temperature = 0.2 }) {
  if (!config.geminiApiKey) {
    const err = new Error('GEMINI_API_KEY is not configured');
    err.code = 'MISSING_KEY';
    throw err;
  }

  const parts = [{ text: `${systemPrompt}\n\n${userPrompt}` }];
  if (image) {
    parts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: image.base64,
      },
    });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.geminiModel
  )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

  const payload = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature,
      responseMimeType: 'application/json',
    },
  };

  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    config.aiTimeoutMs
  );

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    const err = new Error(`Gemini HTTP ${response.status}: ${bodyText.slice(0, 200)}`);
    err.status = response.status;
    err.code = response.status === 429 ? 'QUOTA_EXCEEDED' : 'PROVIDER_ERROR';
    throw err;
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  const parsed = extractJsonObject(text);
  return {
    provider: 'gemini',
    model: config.geminiModel,
    data: parsed,
  };
}

function getOrderedProviders(preferredProvider) {
  const primary = (preferredProvider || config.aiPrimaryProvider || 'openrouter').toLowerCase();
  if (primary === 'gemini') {
    return ['gemini', 'openrouter'];
  }
  return ['openrouter', 'gemini'];
}

/**
 * Executes a structured JSON AI request with retries and provider fallback.
 * Never throws ungracefully when keys are missing — returns { ok: false, errors } so
 * agents can fall back to deterministic pipelines or surface a clean error.
 */
async function generateStructuredJson({
  systemPrompt,
  userPrompt,
  image = null,
  validate = null,
  preferredProvider = null,
  temperature = 0.2,
}) {
  const providers = getOrderedProviders(preferredProvider);
  const errors = [];

  for (const providerName of providers) {
    const isConfigured =
      providerName === 'openrouter' ? Boolean(config.openRouterApiKey) : Boolean(config.geminiApiKey);

    if (!isConfigured) {
      errors.push({
        provider: providerName,
        code: 'MISSING_KEY',
        message: `${providerName.toUpperCase()} API key is not configured`,
      });
      continue;
    }

    const maxAttempts = Math.max(1, config.aiMaxRetries);
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const result =
          providerName === 'openrouter'
            ? await callOpenRouter({ systemPrompt, userPrompt, image, temperature })
            : await callGemini({ systemPrompt, userPrompt, image, temperature });

        if (typeof validate === 'function') {
          const validated = validate(result.data);
          return {
            ok: true,
            provider: result.provider,
            model: result.model,
            data: validated,
            attempts: attempt,
            errors,
          };
        }

        return {
          ok: true,
          provider: result.provider,
          model: result.model,
          data: result.data,
          attempts: attempt,
          errors,
        };
      } catch (err) {
        errors.push({
          provider: providerName,
          attempt,
          code: err.name === 'AbortError' ? 'TIMEOUT' : err.code || 'ERROR',
          message: err.name === 'AbortError' ? 'Request timed out' : err.message,
        });

        // Do not retry missing keys or 401/403 auth errors
        if (err.code === 'MISSING_KEY' || err.status === 401 || err.status === 403) {
          break;
        }
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 350 * attempt));
        }
      }
    }
  }

  return {
    ok: false,
    provider: 'none',
    model: null,
    data: null,
    errors,
  };
}

async function checkProviderHealth({ liveProbe = false } = {}) {
  const openrouterConfigured = Boolean(config.openRouterApiKey);
  const geminiConfigured = Boolean(config.geminiApiKey);

  const status = {
    primaryProvider: config.aiPrimaryProvider,
    fallbackOrder: getOrderedProviders(),
    providers: {
      openrouter: {
        configured: openrouterConfigured,
        model: config.openRouterModel,
        role: config.aiPrimaryProvider === 'openrouter' ? 'primary' : 'fallback',
        liveStatus: openrouterConfigured ? 'configured' : 'unconfigured',
      },
      gemini: {
        configured: geminiConfigured,
        model: config.geminiModel,
        role: config.aiPrimaryProvider === 'gemini' ? 'primary' : 'fallback',
        liveStatus: geminiConfigured ? 'configured' : 'unconfigured',
      },
    },
    deterministicFallbackAvailable: true,
    checkedAt: new Date().toISOString(),
  };

  if (liveProbe) {
    if (openrouterConfigured) {
      try {
        const res = await callOpenRouter({
          systemPrompt: 'Return JSON only.',
          userPrompt: 'Return {"status":"ok"}',
        });
        status.providers.openrouter.liveStatus = res?.data?.status === 'ok' ? 'healthy' : 'degraded';
      } catch (err) {
        status.providers.openrouter.liveStatus = 'error';
        status.providers.openrouter.error = err.message;
      }
    }
    if (geminiConfigured) {
      try {
        const res = await callGemini({
          systemPrompt: 'Return JSON only.',
          userPrompt: 'Return {"status":"ok"}',
        });
        status.providers.gemini.liveStatus = res?.data?.status === 'ok' ? 'healthy' : 'degraded';
      } catch (err) {
        status.providers.gemini.liveStatus = 'error';
        status.providers.gemini.error = err.message;
      }
    }
  }

  return status;
}

module.exports = {
  extractJsonObject,
  generateStructuredJson,
  checkProviderHealth,
};
