// ===== 1. العناصر =====
const canvas = document.getElementById("radar");
const ctx = canvas.getContext("2d");
const scanBtn = document.getElementById("scanBtn");
const statusText = document.getElementById("status");
const resultList = document.getElementById("resultList");
const explainText = document.getElementById("explainText");

const soilType = document.getElementById("soilType");
const depthRange = document.getElementById("depthRange");
const depthValue = document.getElementById("depthValue");
const moisture = document.getElementById("moisture");
const moistureValue = document.getElementById("moistureValue");

// ===== 2. الحالة =====
let scanActive = false;
let animationId = null;

// ===== 3. الصوت (Web Audio) =====
let audioCtx = null;
function playBeep(freq = 600, duration = 0.08, type = "sine", volume = 0.12) {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

// ===== 4. محاكاة الإشارة (A-Scan واقعي) =====
function drawSignal(progress, targets, velocity, maxDepth) {
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // خلفية + شبكة
    ctx.fillStyle = "#0a0a12";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#1f1f35";
    for (let y = 0; y < h; y += 25) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // محور الزمن (الأفقي)
    ctx.fillStyle = "#7a7a9a";
    ctx.font = "11px Arial";
    ctx.fillText("الزمن (ns) →", w - 100, h - 8);

    // رسم الإشارة على شكل A-Scan
    ctx.strokeStyle = "#00ffcc";
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    const centerY = h / 2;
    for (let x = 0; x < w; x++) {
        const t = (x / w) * 40; // زمن الرحلة (ns)
        let amplitude = Math.sin(t * 8) * 4; // موجة مرسلة

        // ارتدادات من الأهداف (كل هدف = قمة)
        for (const target of targets) {
            // زمن رحلة الموجة للهدف: t = 2*d / v
            const travelTime = (2 * target.depth) / velocity;
            const delta = t - travelTime;
            // قمة جاوسية (Gaussian pulse)
            amplitude += target.strength * 40 * Math.exp(-(delta * delta) / 0.6);
        }

        // ضوضاء
        amplitude += (Math.random() - 0.5) * 3;

        const y = centerY - amplitude;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // خط عمق تقدم المسح
    const scanX = (progress / 100) * w;
    ctx.strokeStyle = "#ff4d6d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(scanX, 0);
    ctx.lineTo(scanX, h);
    ctx.stroke();

    // نص العمق
    ctx.fillStyle = "#00ffcc";
    ctx.font = "13px Arial";
    const currentDepth = (progress / 100) * maxDepth;
    ctx.fillText(`العمق: ${currentDepth.toFixed(1)} م`, 8, 18);
    ctx.fillText(`v = ${velocity} م/ns`, 8, 34);
}

// ===== 5. توليد أهداف عشوائية (فراغ / معدن / ذهب) =====
function generateTargets(maxDepth, moistureVal) {
    const targets = [];
    const count = 1 + Math.floor(Math.random() * 3); // 1-3 أهداف

    for (let i = 0; i < count; i++) {
        const depth = 2 + Math.random() * (maxDepth - 4);
        const r = Math.random();
        let type, strength;

        // الرطوبة بتقلل احتمال الذهب/المعادن
        const moisturePenalty = moistureVal / 100;

        if (r < 0.5) {
            type = "void"; strength = 1.0;
        } else if (r < 0.8) {
            type = "metal"; strength = 0.8 * (1 - moisturePenalty * 0.5);
        } else {
            type = "gold"; strength = 0.6 * (1 - moisturePenalty * 0.7);
        }

        // الإشارة بتضعف مع العمق (attenuation)
        const attenuated = strength * Math.exp(-depth / maxDepth);

        targets.push({ depth, type, strength: attenuated });
    }
    return targets;
}

// ===== 6. حساب الاحتمالات =====
function computeProbabilities(targets) {
    const probs = { void: 0, metal: 0, gold: 0 };
    let total = 0;
    targets.forEach(t => {
        probs[t.type] += t.strength;
        total += t.strength;
    });
    for (const k in probs) probs[k] = total > 0 ? (probs[k] / total) * 100 : 0;
    return probs;
}

// ===== 7. بدء المسح =====
function startScan() {
    if (scanActive) return;
    scanActive = true;
    scanBtn.disabled = true;
    statusText.textContent = "جاري المسح...";

    const velocity = parseFloat(soilType.value);
    const maxDepth = +depthRange.value;
    const moistureVal = +moisture.value;

    const targets = generateTargets(maxDepth, moistureVal);

    let progress = 0;
    const duration = 2500; // ms
    const startTime = performance.now();

    function animate(now) {
        const elapsed = now - startTime;
        progress = Math.min(100, (elapsed / duration) * 100);

        drawSignal(progress, targets, velocity, maxDepth);

        // بيب خفيف أثناء المسح
        if (Math.floor(progress) % 10 === 0) playBeep(280 + progress * 3, 0.04, "triangle", 0.05);

        if (progress < 100) {
            animationId = requestAnimationFrame(animate);
        } else {
            scanActive = false;
            scanBtn.disabled = false;
            finishScan(targets, velocity, maxDepth);
        }
    }
    animationId = requestAnimationFrame(animate);
}

// ===== 8. نهاية المسح: الاحتمالات + التفسير =====
function finishScan(targets, velocity, maxDepth) {
    const probs = computeProbabilities(targets);

    // ترتيب حسب الاحتمال
    const labels = {
        void: "🕳️ فراغ محتمل",
        metal: "🔩 جسم معدني",
        gold: "🥇 ذهب / معدن ثمين"
    };
    const sorted = Object.entries(probs).sort((a, b) => b[1] - a[1]);

    resultList.innerHTML = "";
    sorted.forEach(([key, val]) => {
        const li = document.createElement("li");
        li.innerHTML = `<span>${labels[key]}</span><span style="color:#00d2ff;font-weight:bold">${val.toFixed(1)}%</span>`;
        resultList.appendChild(li);
    });

    // التفسير العلمي
    const deepest = targets.reduce((a, b) => a.depth > b.depth ? a : b, targets[0]);
    const travelTime = (2 * deepest.depth / velocity).toFixed(1);
    explainText.textContent =
        `أعمق هدف على عمق ≈ ${deepest.depth.toFixed(1)} متر. ` +
        `سرعة الموجة في التربة المختارة v = ${velocity} م/نانوثانية. ` +
        `زمن الرحلة (ذهاب وعودة) t = 2×d/v ≈ ${travelTime} نانوثانية. ` +
        `الإشارة ضعفت مع العمق (attenuation ≈ e^(-d/maxDepth)). ` +
        `النتائج احتمالية لأن التربة والرطوبة والضوضاء تؤثر على القراءة.`;

    statusText.textContent = "انتهى المسح ✅";

    // صوت النتيجة
    const topType = sorted[0][0];
    if (topType === "gold") {
        playBeep(880, 0.12, "square");
        setTimeout(() => playBeep(1100, 0.12, "square"), 130);
        setTimeout(() => playBeep(1320, 0.2, "square"), 260);
    } else if (topType === "void") {
        playBeep(440, 0.2, "sine");
    } else {
        playBeep(300, 0.12, "sine");
    }

    if (navigator.vibrate) navigator.vibrate(80);
}

// ===== 9. الأحداث =====
scanBtn.addEventListener("click", startScan);
depthRange.addEventListener("input", () => depthValue.textContent = depthRange.value);
moisture.addEventListener("input", () => moistureValue.textContent = moisture.value);

// رسم أولي
drawSignal(0, [], 0.10, 30);