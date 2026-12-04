/**
 * بوت واتساب مكتبة الشريف — نسخة Vercel (مجانية)
 * ===========================================
 * نفس البوت اللي في worker.js لكن بصيغة Vercel Serverless Function.
 * حالة الطلبات محفوظة في Vercel KV (Upstash Redis — مجاني) عن طريق REST،
 * ولو الـ KV مش مربوط بيستخدم الذاكرة كبديل مؤقت.
 * متغيرات البيئة المطلوبة في Vercel:
 *   WHATSAPP_TOKEN, PHONE_NUMBER_ID, VERIFY_TOKEN
 *   KV_REST_API_URL, KV_REST_API_TOKEN (اختياري — من Vercel KV)
 */
const CONFIG = {
  libraryName: "مكتبة الشريف",
  phone: "01019267002",
  address: "قرية ليكو – مركز أبو كبير – محافظة الشرقية",
  hours: "يومياً من 9 صباحاً حتى 11 مساءً",
  ownerNumber: "201019267002",
};
const JOBS = [
  "السكك الحديدية: 2666 وظيفة فنية – التقديم حتى 13 ديسمبر 2026",
  "النقل: 109 وظائف – التقديم حتى 13 ديسمبر 2026",
  "الصوامع والتخزين: التقديم حتى السبت 5 ديسمبر 2026",
  "هيئة الرقابة النووية والإشعاعية: 22 وظيفة – التقديم حتى 18 ديسمبر 2026",
  "النيابة العامة (ندب للموظفين الحكوميين فقط): حتى 31 ديسمبر 2026",
];
const SERVICES = `خدماتنا في ${CONFIG.libraryName}:
1) خدمات حكومية إلكترونية (وظايف – تموين – شهادات)
2) دفع فواتير وشحن وتحويل فلوس
3) طباعة وتصوير وكتابة
4) خدمات طلاب وتعليم
5) كمبيوتر وموبايل
6) خدمات للتجار وأصحاب المحلات
7) خدمات متنوعة
قولي رقم الخدمة اللي محتاجها، أو اكتب "اطلب" عشان نبدأ طلبك.`;
const MAIN_MENU = `أهلاً بيك في ${CONFIG.libraryName} 👋
أنا مساعد المكتبة، أقدر أساعدك في:
• الخدمات – اكتب "الخدمات"
• التقديم على وظيفة – اكتب "وظايف"
• عمل طلب جديد – اكتب "اطلب"
• العنوان والتواصل – اكتب "العنوان"`;
// أسماء الخدمات حسب رقمها في قائمة الخدمات (1–7)
const SERVICE_NAMES = [
  "خدمات حكومية إلكترونية",
  "دفع فواتير وشحن وتحويل فلوس",
  "طباعة وتصوير وكتابة",
  "خدمات طلاب وتعليم",
  "كمبيوتر وموبايل",
  "خدمات للتجار وأصحاب المحلات",
  "خدمات متنوعة",
];
function serviceNumber(text) {
  const t = (text || "").trim();
  if (/^[1-7]$/.test(t)) return Number(t);
  const i = "١٢٣٤٥٦٧".indexOf(t);
  return i >= 0 ? i + 1 : 0;
}
// ---- تخزين حالة المحادثة ----
const memSessions = new Map();
async function kvGet(key) {
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) return null;
  try {
    const r = await fetch(`${process.env.KV_REST_API_URL}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` },
    });
    const j = await r.json();
    return j.result ? JSON.parse(j.result) : null;
  } catch { return null; }
}
async function kvSet(key, val) {
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) return;
  try {
    await fetch(
      `${process.env.KV_REST_API_URL}/set/${encodeURIComponent(key)}/${encodeURIComponent(JSON.stringify(val))}`,
      { headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` } }
    );
  } catch { /* تجاهل — الذاكرة بديل مؤقت */ }
}
async function getSession(from) {
  const saved = await kvGet("s:" + from);
  if (saved && saved.updatedAt && Date.now() - saved.updatedAt > 15 * 60 * 1000) return { step: "idle", order: {} };
  if (saved) return saved;
  return memSessions.get(from) || { step: "idle", order: {} };
}
async function saveSession(from, session) {
  session.updatedAt = Date.now();
  memSessions.set(from, session);
  await kvSet("s:" + from, session);
}
// ---- إرسال رسايل واتساب ----
async function sendText(to, body) {
  const res = await fetch(`https://graph.facebook.com/v19.0/${process.env.PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body },
    }),
  });
  const data = await res.json().catch(() => ({})); console.log("sendText:", res.status, "to", to, JSON.stringify(data)); if (!res.ok) console.log("send failed:", res.status, JSON.stringify(data));
}
async function sendButtons(to, body, buttons) {
  const res = await fetch(`https://graph.facebook.com/v19.0/${process.env.PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: body },
        action: { buttons: buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })) },
      },
    }),
  });
  const data2 = await res.json().catch(() => ({})); console.log("sendButtons:", res.status, "to", to, JSON.stringify(data2)); if (!res.ok) await sendText(to, body);
}
async function markRead(messageId) {
  await fetch(`https://graph.facebook.com/v19.0/${process.env.PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId }),
  });
}
function contains(text, ...words) {
  return words.some((w) => text.includes(w));
}
function pendingPrompt(session) {
  if (session.step === "awaiting_name") return "📌 نكمل طلبك: اكتب اسمك الكامل";
  if (session.step === "awaiting_service") return "📌 نكمل طلبك: اكتب الخدمة اللي محتاجها";
  if (session.step === "awaiting_details") return "📌 نكمل طلبك: اكتب أي تفاصيل زيادة عن طلبك (أو اكتب \"لا يوجد\")";
  if (session.step === "awaiting_confirm") return `📋 ملخص طلبك:\n👤 الاسم: ${session.order.name}\n🛎️ الخدمة: ${session.order.service}\n📝 التفاصيل: ${session.order.details}\n\nاكتب "تأكيد" عشان نبعت الطلب، أو "إلغاء" لو عايز تلغيه.`;
  return "";
}
async function handleMessage(from, text, messageId) {
  await markRead(messageId);
  const msg = (text || "").trim();
  const lower = msg.toLowerCase();
  const session = await getSession(from);
  // أوامر عامة أثناء الطلب (عنوان / خدمات / مواعيد / سعر / شكرًا / القائمة):
  // تتنفذ حتى لو فيه طلب شغال، من غير ما تتسجل كبيانات للطلب.
  if (session.step !== "idle") {
    if (contains(lower, "عنوان", "فين", "مكان", "موقع", "لوكيشن")) {
      await sendText(from, `📍 عنواننا: ${CONFIG.address}\n📞 تليفون المكتبة: ${CONFIG.phone}\n🕐 مواعيد العمل: ${CONFIG.hours}\n\n${pendingPrompt(session)}`);
      return;
    }
    if (contains(lower, "الخدمات", "خدمات")) {
      await sendText(from, SERVICES + `\n\n${pendingPrompt(session)}`);
      return;
    }
    if (contains(lower, "مواعيد", "بتفتح", "بتقفل", "امتى", "إمتى")) {
      await sendText(from, `مواعيد العمل: ${CONFIG.hours}\nمستنيينك في أي وقت 🙂\n\n${pendingPrompt(session)}`);
      return;
    }
    if (contains(lower, "سعر", "اسعار", "أسعار", "بكام", "تكلفة")) {
      await sendText(from, `💰 الأسعار حسب الخدمة يا فندم 🙂\nقولي انت محتاج إيه بالظبط وهنقولك سعره.\n\n${pendingPrompt(session)}`);
      return;
    }
    if (contains(lower, "شكرا", "شكراً", "تسلم")) {
      await sendText(from, `العفو يا فندم، نورتنا 🙂 مكتبة الشريف في خدمتك أي وقت.\n\n${pendingPrompt(session)}`);
      return;
    }
    if (contains(lower, "سلام", "اهلا", "أهلا", "مرحبا", "هاي", "صباح", "مساء", "القائمة", "القايمه", "ابدأ", "ابدا")) {
      session.step = "idle";
      session.order = {};
      await saveSession(from, session);
      await sendButtons(from, MAIN_MENU, [
        { id: "services", title: "الخدمات" },
        { id: "order", title: "اطلب خدمة" },
        { id: "address", title: "العنوان" },
      ]);
      return;
    }
  }
  if (session.step !== "idle") {
    if (contains(lower, "الغاء", "إلغاء", "الغي")) {
      session.step = "idle";
      session.order = {};
      await saveSession(from, session);
      await sendText(from, "تم إلغاء الطلب، لو احتجت أي حاجة اكتب \"القائمة\".");
      return;
    }
    if (session.step === "awaiting_name") {
      session.order.name = msg;
      const hasService = !!session.order.service;
      session.step = hasService ? "awaiting_details" : "awaiting_service";
      await saveSession(from, session);
      if (hasService) {
        await sendText(from, `👍 تمام يا ${msg}، طلبك: ${session.order.service}\nاكتب أي تفاصيل زيادة عن طلبك (أو اكتب "لا يوجد"):`);
      } else {
        await sendText(from, `تمام يا ${msg} 👍\nاكتب الخدمة اللي محتاجها (مثال: طباعة 20 نسخة، تقديم على وظيفة، دفع فاتورة كهربا)`);
      }
      return;
    }
    if (session.step === "awaiting_service") {
      const picked = serviceNumber(msg);
      session.order.service = picked ? SERVICE_NAMES[picked - 1] : msg;
      session.step = "awaiting_details";
      await saveSession(from, session);
      await sendText(from, "تمام، اكتب أي تفاصيل زيادة عن طلبك (أو اكتب \"لا يوجد\"):");
      return;
    }
    if (session.step === "awaiting_details") {
      session.order.details = msg === "لا يوجد" ? "—" : msg;
      session.step = "awaiting_confirm";
      await saveSession(from, session);
      await sendText(
        from,
        `ملخص طلبك:\n👤 الاسم: ${session.order.name}\n🛎️ الخدمة: ${session.order.service}\n📝 التفاصيل: ${session.order.details}\n\nاكتب "تأكيد" عشان نبعت الطلب، أو "إلغاء" لو عايز تلغيه.`
      );
      return;
    }
    if (session.step === "awaiting_confirm") {
      if (contains(lower, "تاكيد", "تأكيد", "تمام", "اوك", "أوك", "نعم")) {
        session.step = "idle";
        const summary = `📩 طلب جديد من واتساب:\n👤 الاسم: ${session.order.name}\n📱 الرقم: ${from}\n🛎️ الخدمة: ${session.order.service}\n📝 التفاصيل: ${session.order.details}`;
        await saveSession(from, session);
        await sendText(from, "تم استلام طلبك بنجاح ✅\nهنرد عليك من المكتبة في أقرب وقت، شكراً لثقتك في مكتبة الشريف 🙏");
        if (CONFIG.ownerNumber) await sendText(CONFIG.ownerNumber, summary);
      } else {
        await sendText(from, "اكتب \"تأكيد\" عشان نبعت الطلب، أو \"إلغاء\" لو عايز تلغيه.");
      }
      return;
    }
  }
  // اختيار خدمة برقمها (1–7) من قائمة الخدمات — يبدأ الطلب بالخدمة المختارة
  const pickedService = serviceNumber(msg);
  if (pickedService) {
    const chosen = SERVICE_NAMES[pickedService - 1];
    session.step = "awaiting_name";
    session.order = { service: chosen };
    await saveSession(from, session);
    await sendText(from, `👍 تمام، اخترت: ${chosen}\nاكتب اسمك الكامل عشان نبدأ طلبك.`);
    return;
  }
  if (contains(lower, "اطلب", "عايز", "أريد", "طلب جديد", "اعمل طلب")) {
    session.step = "awaiting_name";
    session.order = {};
    await saveSession(from, session);
    await sendText(from, "تمام، نبدأ طلبك 👍\nاكتب اسمك الكامل:");
    return;
  }
  if (contains(lower, "الخدمات", "خدمات", "ايه خدماتكم", "إيه خدماتكم")) {
    await sendText(from, SERVICES);
    return;
  }
  if (contains(lower, "وظايف", "وظائف", "وظيفة", "تقديم", "شغل")) {
    await sendText(
      from,
      `الوظائف المفتوحة حالياً 💼\n${JOBS.map((j) => "• " + j).join("\n")}\n\nعشان نقدملك إحنا، اكتب "اطلب" عشان نبدأ طلبك، أو كلمنا مباشرة على ${CONFIG.phone}.`
    );
    return;
  }
  if (contains(lower, "سعر", "اسعار", "أسعار", "بكام", "تكلفة")) {
    await sendText(from, "الأسعار حسب الخدمة يا فندم 🙂\nقولي انت محتاج إيه بالظبط وهنقولك سعره، أو اكتب \"اطلب\" عشان نبدأ الطلب وهنرد عليك بالسعر مع تأكيد الطلب.");
    return;
  }
  if (contains(lower, "عنوان", "فين", "مكان", "موقع", "لوكيشن")) {
    await sendText(from, `📍 عنواننا: ${CONFIG.address}\n📞 تليفون المكتبة: ${CONFIG.phone}\n🕐 مواعيد العمل: ${CONFIG.hours}`);
    return;
  }
  if (contains(lower, "مواعيد", "بتفتح", "بتقفل", "امتى", "إمتى")) {
    await sendText(from, `مواعيد العمل: ${CONFIG.hours}\nمستنيينك في أي وقت 🙂`);
    return;
  }
  if (contains(lower, "شكرا", "شكراً", "تسلم")) {
    await sendText(from, "العفو يا فندم، نورتنا 🙂 مكتبة الشريف في خدمتك أي وقت.");
    return;
  }
  if (contains(lower, "سلام", "اهلا", "أهلا", "مرحبا", "هاي", "صباح", "مساء", "القائمة", "القايمه", "ابدأ", "ابدا")) {
    await sendButtons(from, MAIN_MENU, [
      { id: "services", title: "الخدمات" },
      { id: "order", title: "اطلب خدمة" },
      { id: "address", title: "العنوان" },
    ]);
    return;
  }
  await sendText(
    from,
    `معلش، مفهمتش طلبك بالظبط 🙂\nاكتب "القائمة" عشان تشوف اللي أقدر أساعدك فيه، أو كلمنا مباشرة على ${CONFIG.phone}.`
  );
}
module.exports = async (req, res) => {
  // 1) التحقق من الـ webhook (بيتعمل مرة واحدة من Meta)
  if (req.method === "GET") {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    if (mode === "subscribe" && token === process.env.VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send("Forbidden");
  }
  // 2) استقبال رسايل واتساب
  if (req.method === "POST") {
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          const value = change.value || {};
          for (const message of value.messages || []) {
            const from = message.from;
            let text = "";
            if (message.type === "text") text = message.text.body;
            else if (message.type === "interactive") {
              text =
                message.interactive?.button_reply?.title ||
                message.interactive?.list_reply?.title ||
                "";
            }
            if (text === "اطلب خدمة") text = "اطلب";
            const btnId = message.interactive?.button_reply?.id || message.interactive?.list_reply?.id || "";
            if (btnId === "services") text = "الخدمات";
            else if (btnId === "order") text = "اطلب";
            else if (btnId === "address") text = "العنوان";
            console.log("incoming:", from, JSON.stringify(text)); await handleMessage(from, text, message.id);
          }
        }
      }
    } catch (e) {
      console.log("webhook error:", e);
    }
    return res.status(200).send("OK");
  }
  return res.status(404).send("Not found");
};
