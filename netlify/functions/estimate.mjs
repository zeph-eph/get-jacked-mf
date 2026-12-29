const MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const env = name => globalThis.Netlify?.env?.get(name) ?? process.env[name];
const json = (body, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });

export default async (request) => {
  const apiKey = env("GEMINI_API_KEY");
  const accessToken = env("NOURISH_AI_ACCESS_TOKEN");
  const allowedOrigin = env("NOURISH_ALLOWED_ORIGIN");
  const origin = request.headers.get("origin");
  if (origin && (!allowedOrigin || origin !== allowedOrigin)) {
    return json({ error: "This app origin is not allowed." }, 403);
  }
  const corsHeaders = origin ? {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type",
    "vary": "Origin",
  } : {};
  const respond = (body, status = 200) => json(body, status, corsHeaders);
  if (request.method === "OPTIONS") {
    if (!origin || !allowedOrigin) return respond({ error: "This app origin is not allowed." }, 403);
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (request.method === "GET") {
    return respond({ configured: Boolean(apiKey && accessToken && allowedOrigin) });
  }
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);
  if (!apiKey || !accessToken || !allowedOrigin) {
    return respond({ error: "Gemini is not configured by the site owner." }, 503);
  }
  const authorization = request.headers.get("authorization") || "";
  if (authorization.length !== accessToken.length + 7 ||
      !constantTimeEqual(authorization, `Bearer ${accessToken}`)) {
    return respond({ error: "Enter the AI access code in My targets and save it on this device." }, 401);
  }

  let payload;
  try {
    const raw = await request.text();
    if (!raw || raw.length > 7_000_000) return respond({ error: "Request is empty or too large." }, 413);
    payload = JSON.parse(raw);
  } catch {
    return respond({ error: "Invalid JSON request." }, 400);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return respond({ error: "Invalid request." }, 400);
  }

  const task = payload.task || "food";
  if (task !== "food" && task !== "workout") return respond({ error: "Unsupported estimate type." }, 400);
  const description = String(payload.description || "").trim().slice(0, 1200);
  const parts = [{
    text: task === "workout"
      ? "Read the visible workout routine in this image. Extract only legible exercise names, set/rep/weight details, cardio types and durations, and daily activity. Do not invent missing details; use 0 for unknown numeric strength details, and omit unclear entries. Estimate total workout duration only when it is legible or reasonably stated in the routine. Return only JSON with total_minutes, strength (items have name, sets, reps, weight_kg), cardio (items have type, minutes), activities (items have name, minutes), and notes. Use minutes and kg. This is data extraction, not medical or training advice."
      : `Estimate approximate nutrition for the food shown or described. Do not give weight-loss advice or a daily calorie target. Return only JSON with name, grams, calories, protein, carbs, fat, and notes. Values are for the complete described/visible serving; grams means estimated edible serving weight. State uncertainty in notes. If the portion cannot be estimated, explain that in notes and use zero values. Description: ${description}`,
  }];
  const image = payload.image;
  if (image) {
    if (typeof image !== "string" || image.length > 6_800_000) {
      return respond({ error: "Use a JPEG, PNG or WebP photo under 5 MB." }, 400);
    }
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
    if (!match || !MIME_TYPES.has(match[1])) return respond({ error: "Invalid photo format." }, 400);
    parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
  }
  if (task === "workout" && !image) return respond({ error: "Take or choose a workout routine photo." }, 400);
  if (task === "food" && !description && !image) return respond({ error: "Describe a meal or attach a photo." }, 400);

  const foodSchema = {
    type: "OBJECT",
    properties: {
      name: { type: "STRING" },
      grams: { type: "NUMBER" },
      calories: { type: "NUMBER" },
      protein: { type: "NUMBER" },
      carbs: { type: "NUMBER" },
      fat: { type: "NUMBER" },
      notes: { type: "STRING" },
    },
    required: ["name", "grams", "calories", "protein", "carbs", "fat", "notes"],
  };
  const workoutSchema = {
    type: "OBJECT",
    properties: {
      total_minutes: { type: "NUMBER" },
      strength: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            name: { type: "STRING" },
            sets: { type: "NUMBER" },
            reps: { type: "NUMBER" },
            weight_kg: { type: "NUMBER" },
          },
          required: ["name", "sets", "reps", "weight_kg"],
        },
      },
      cardio: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: { type: { type: "STRING" }, minutes: { type: "NUMBER" } },
          required: ["type", "minutes"],
        },
      },
      activities: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: { name: { type: "STRING" }, minutes: { type: "NUMBER" } },
          required: ["name", "minutes"],
        },
      },
      notes: { type: "STRING" },
    },
    required: ["total_minutes", "strength", "cardio", "activities", "notes"],
  };
  const schema = task === "workout" ? workoutSchema : foodSchema;
  let response;
  try {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", responseSchema: schema },
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    return respond({ error: "Gemini is unavailable. Check the site connection and try again." }, 502);
  }
  if (!response.ok) {
    console.error("Gemini API request failed", { status: response.status });
    const error = response.status === 400
      ? "Gemini rejected the request (HTTP 400). Check GEMINI_API_KEY and the model request settings."
      : response.status === 401 || response.status === 403
        ? "Gemini rejected the server API key or this key does not have Gemini API access. Check GEMINI_API_KEY in Netlify."
        : response.status === 404
          ? "Gemini model endpoint was not found (HTTP 404). Check model availability."
          : response.status === 429
            ? "Gemini quota or rate limit reached (HTTP 429). Check the project's Gemini quota."
            : `Gemini request failed (HTTP ${response.status}). Check the Netlify key, model availability, and provider quota.`;
    return respond({ error }, 502);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    return respond({ error: "Gemini returned an unreadable response." }, 502);
  }
  let estimate;
  try {
    estimate = JSON.parse(result.candidates[0].content.parts[0].text);
  } catch {
    return respond({ error: "Gemini returned no usable estimate." }, 502);
  }
  if (!estimate || typeof estimate !== "object" || Array.isArray(estimate)) {
    return respond({ error: "Gemini returned an invalid estimate." }, 502);
  }
  if (task === "workout") {
    const validName = value => typeof value === "string" && value.trim().length > 0 && value.length <= 120;
    const validMinutes = value => Number.isFinite(value) && value > 0 && value <= 1440;
    if (!Number.isFinite(estimate.total_minutes) || estimate.total_minutes < 0 || estimate.total_minutes > 1440 ||
        !Array.isArray(estimate.strength) || estimate.strength.length > 30 ||
        !Array.isArray(estimate.cardio) || estimate.cardio.length > 20 ||
        !Array.isArray(estimate.activities) || estimate.activities.length > 20) {
      return respond({ error: "Gemini returned an invalid workout routine." }, 502);
    }
    const validStrength = estimate.strength.every(item => item && validName(item.name) &&
      Number.isInteger(item.sets) && item.sets >= 0 && item.sets <= 1000 &&
      Number.isInteger(item.reps) && item.reps >= 0 && item.reps <= 1000 &&
      Number.isFinite(item.weight_kg) && item.weight_kg >= 0 && item.weight_kg <= 2000);
    const validCardio = estimate.cardio.every(item => item && validName(item.type) && validMinutes(item.minutes));
    const validActivities = estimate.activities.every(item => item && validName(item.name) && validMinutes(item.minutes));
    if (!validStrength || !validCardio || !validActivities) {
      return respond({ error: "Gemini returned invalid workout details." }, 502);
    }
    if (estimate.total_minutes === 0 && !estimate.strength.length && !estimate.cardio.length && !estimate.activities.length) {
      return respond({ error: "No workout details were readable in that photo. Try a clearer image or enter the workout manually." }, 422);
    }
    const strength = estimate.strength.map(item => ({
      name: item.name.trim(),
      sets: item.sets,
      reps: item.reps,
      weight_kg: item.weight_kg,
    }));
    const cardio = estimate.cardio.map(item => ({ type: item.type.trim(), minutes: item.minutes }));
    const activities = estimate.activities.map(item => ({ name: item.name.trim(), minutes: item.minutes }));
    return respond({
      total_minutes: Math.round(estimate.total_minutes),
      strength,
      cardio,
      activities,
      notes: String(estimate.notes || "Review the routine details before saving.").slice(0, 500),
    });
  }
  const numbers = ["grams", "calories", "protein", "carbs", "fat"];
  if (numbers.some(key => !Number.isFinite(estimate[key]) || estimate[key] < 0 || estimate[key] > 100_000)) {
    return respond({ error: "Gemini returned invalid nutrition values." }, 502);
  }
  return respond({
    name: String(estimate.name || "Food estimate").slice(0, 160),
    grams: estimate.grams,
    calories: estimate.calories,
    protein: estimate.protein,
    carbs: estimate.carbs,
    fat: estimate.fat,
    source: "Gemini estimate",
    notes: String(estimate.notes || "Approximate only. Review portion and nutrition label.").slice(0, 500),
  });
};

function constantTimeEqual(a, b) {
  let mismatch = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    mismatch |= (a.charCodeAt(i % a.length) || 0) ^ (b.charCodeAt(i % b.length) || 0);
  }
  return mismatch === 0;
}
