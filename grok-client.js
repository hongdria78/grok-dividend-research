/* ==========================================================================
   grok-client.js — a tiny, dependency-free client for the xAI Grok API.

   Endpoint : https://api.x.ai/v1/chat/completions
   Model    : grok-3 by default (selectable in the UI)
   Auth     : the visitor's own key, stored in localStorage by app.js.
              No key is hard-coded, and there is no backend to leak it to.
   Streaming: server-sent events, with a non-streaming fallback.
   ========================================================================== */
(function (global) {
  'use strict';

  var ENDPOINT = 'https://api.x.ai/v1/chat/completions';
  var DEFAULT_MODEL = 'grok-3';
  var MODELS = ['grok-3', 'grok-4', 'grok-4-fast'];

  function GrokError(message, code, status) {
    var err = new Error(message);
    err.name = 'GrokError';
    err.code = code || 'grok_error';
    err.status = status || 0;
    return err;
  }

  function looksLikeKey(key) {
    return typeof key === 'string' && /^xai-[A-Za-z0-9_\-]{8,}$/.test(key.trim());
  }

  function detailOf(body) {
    if (!body) return '';
    var detail = body.error ? (body.error.message || body.error) : (body.message || '');
    if (typeof detail !== 'string') {
      try { detail = JSON.stringify(detail); } catch (e) { detail = ''; }
    }
    return detail;
  }

  function friendlyError(status, body) {
    var detail = detailOf(body);
    if (status === 400) {
      if (/api key|unauthor|credential|authenticat/i.test(detail)) {
        return GrokError('That API key was not accepted. Copy it again from console.x.ai and check for a missing character.', 'unauthorized', status);
      }
      return GrokError('Grok could not read the request. ' + (detail || 'Try a shorter prompt or another model.'), 'bad_request', status);
    }
    if (status === 401) {
      return GrokError('That API key was not accepted. It may be mistyped, revoked, or from another service. Check console.x.ai and try again.', 'unauthorized', status);
    }
    if (status === 403) {
      return GrokError('This key is not allowed to use that model. Pick grok-3 in the model list, or check the key\u2019s permissions on console.x.ai.', 'forbidden', status);
    }
    if (status === 404) {
      return GrokError('That model name was not found. Choose grok-3, grok-4 or grok-4-fast.', 'not_found', status);
    }
    if (status === 413) {
      return GrokError('The request was too large for the model. Analyze one ticker instead of the whole portfolio.', 'too_large', status);
    }
    if (status === 429) {
      return GrokError('Grok is rate-limiting this key, or the account has no credits left. Wait a minute, or check usage on console.x.ai.', 'rate_limited', status);
    }
    if (status >= 500) {
      return GrokError('Grok had a server problem (HTTP ' + status + '). Try again in a moment.', 'server', status);
    }
    return GrokError('Grok answered with HTTP ' + status + '. ' + detail, 'http_error', status);
  }

  function networkError(err) {
    var msg = String((err && err.message) || err);
    if (/Failed to fetch|NetworkError|load failed/i.test(msg)) {
      return GrokError('Could not reach api.x.ai. Check the connection. If the page was opened directly from a file, browsers block cross-site requests — serve it from http://localhost or GitHub Pages instead.', 'network', 0);
    }
    return GrokError(msg, 'network', 0);
  }

  /**
   * Send a chat completion request.
   * @param {Object} opts
   * @param {string} opts.apiKey
   * @param {string} [opts.model]
   * @param {Array<{role:string, content:string}>} opts.messages
   * @param {number} [opts.temperature]
   * @param {number} [opts.maxTokens]
   * @param {function(string):void} [opts.onDelta] called with each streamed chunk
   * @param {AbortSignal} [opts.signal]
   * @returns {Promise<string>} the full answer
   */
  async function chat(opts) {
    var apiKey = (opts.apiKey || '').trim();
    if (!looksLikeKey(apiKey)) {
      throw GrokError('Add your xAI API key first (console.x.ai → API Keys).', 'missing_key', 0);
    }
    var payload = {
      model: opts.model || DEFAULT_MODEL,
      messages: opts.messages,
      temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.5,
      max_tokens: opts.maxTokens || 1100,
      stream: Boolean(opts.onDelta)
    };

    var res;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + apiKey
        },
        body: JSON.stringify(payload),
        signal: opts.signal
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw networkError(err);
    }

    if (!res.ok) {
      var body = null;
      try { body = await res.json(); } catch (e) { /* not JSON */ }
      throw friendlyError(res.status, body);
    }

    if (!payload.stream || !res.body) {
      var data = await res.json();
      return extractText(data);
    }
    return readStream(res, opts.onDelta);
  }

  function extractText(data) {
    var choice = data && data.choices && data.choices[0];
    var text = choice && choice.message && choice.message.content;
    if (Array.isArray(text)) {
      text = text.map(function (part) { return part && part.text ? part.text : ''; }).join('');
    }
    if (!text || typeof text !== 'string') {
      throw GrokError('Grok returned an empty answer. Try again.', 'empty', 0);
    }
    return text;
  }

  async function readStream(res, onDelta) {
    var reader = res.body.getReader();
    var decoder = new TextDecoder('utf-8');
    var buffer = '';
    var full = '';
    while (true) {
      var step = await reader.read();
      if (step.done) break;
      buffer += decoder.decode(step.value, { stream: true });
      var events = buffer.split('\n\n');
      buffer = events.pop() || '';
      for (var i = 0; i < events.length; i++) {
        var lines = events[i].split('\n');
        for (var j = 0; j < lines.length; j++) {
          var line = lines[j].trim();
          if (!line || line.charAt(0) === ':') continue;
          if (line.indexOf('data:') !== 0) continue;
          var chunk = line.slice(5).trim();
          if (chunk === '[DONE]') continue;
          var parsed;
          try { parsed = JSON.parse(chunk); } catch (e) { continue; }
          if (parsed && parsed.error) throw friendlyError(parsed.error.status || 400, parsed);
          var choice = parsed && parsed.choices && parsed.choices[0];
          var delta = choice && (choice.delta || choice.message);
          var piece = delta && delta.content;
          if (Array.isArray(piece)) {
            piece = piece.map(function (p) { return p && p.text ? p.text : ''; }).join('');
          }
          if (piece) {
            full += piece;
            onDelta(piece);
          }
        }
      }
    }
    if (!full) throw GrokError('Grok returned an empty answer. Try again.', 'empty', 0);
    return full;
  }

  /** A one-line round trip, used by the "Test connection" action. */
  async function ping(opts) {
    var answer = await chat({
      apiKey: opts.apiKey,
      model: opts.model,
      messages: [{ role: 'user', content: 'Reply with exactly: DividendLens is ready.' }],
      maxTokens: 20,
      temperature: 0
    });
    return answer.trim();
  }

  global.GrokClient = {
    ENDPOINT: ENDPOINT,
    DEFAULT_MODEL: DEFAULT_MODEL,
    MODELS: MODELS,
    chat: chat,
    ping: ping,
    looksLikeKey: looksLikeKey,
    GrokError: GrokError
  };
})(window);
