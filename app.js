import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
const app = document.getElementById('app');
const LINE_OA = 'https://line.me/R/ti/p/@830dlfjy';
const SLIP_FN = SUPABASE_URL + '/functions/v1/order-slip';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baht = (v) => Number(v).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const dateLabel = (iso) => { const [y, m, d] = iso.split('-').map(Number); const dow = new Date(y, m - 1, d).getDay(); return `วัน${TH_DAYS[dow]}ที่ ${d} ${TH_MONTHS[m - 1]}`; };
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };

let menu = [], qty = {}, minDate = '';

async function load() {
  const tok = new URLSearchParams(location.search).get('o');
  if (tok) return showOrder(tok);
  const { data, error } = await db.rpc('public_menu');
  if (error || !data?.length) {
    app.innerHTML = `<div class="card center"><p>ตอนนี้โหลดเมนูไม่ได้</p><p class="muted small">ลองใหม่อีกครั้ง หรือทักแชทร้านได้เลย</p><a class="btn line block" href="${LINE_OA}">ทักแชทร้านใน LINE</a></div>`;
    return;
  }
  menu = data; minDate = data[0].min_date;
  menu.forEach((m) => (qty[m.id] ??= 0));
  render();
}

function render() {
  const days = Array.from({ length: 14 }, (_, i) => addDays(minDate, i));
  app.innerHTML = `
    <div class="card">
      <h2>เลือกไส้</h2>
      ${menu.map((m) => `<div class="item"><div><div class="name">${esc(m.name)}</div><div class="muted small">${baht(m.price)} บาท</div></div>
        <div class="stepper"><button type="button" data-minus="${m.id}" aria-label="ลด ${esc(m.name)}">−</button><span class="q" id="q${m.id}">${qty[m.id]}</span><button type="button" data-plus="${m.id}" aria-label="เพิ่ม ${esc(m.name)}">+</button></div></div>`).join('')}
    </div>
    <div class="card">
      <h2>วันและเวลารับ</h2>
      <label for="date">วันรับ</label>
      <select id="date">${days.map((d) => `<option value="${d}">${dateLabel(d)}</option>`).join('')}</select>
      <label for="time">เวลาที่สะดวก</label>
      <input id="time" maxlength="30" placeholder="เช่น 12:00 หรือ ช่วงพักเที่ยง">
      <label for="place">ที่อยู่ / จุดรับ</label>
      <textarea id="place" maxlength="200" placeholder="เช่น หน้าคณะ… ตึก… หรือแชร์โลเคชันในแชท LINE ทีหลังก็ได้"></textarea>
      <ul class="rules"><li>สั่งก่อน 20:00 รับได้วันถัดไป</li></ul>
    </div>
    <div class="card">
      <h2>ข้อมูลผู้สั่ง</h2>
      <label for="name">ชื่อ</label>
      <input id="name" maxlength="60" autocomplete="name">
      <label for="contact">ชื่อ LINE หรือเบอร์โทร</label>
      <input id="contact" maxlength="60" placeholder="ไว้ให้ร้านติดต่อกลับ">
      <label for="note">หมายเหตุ (ถ้ามี)</label>
      <input id="note" maxlength="100">
    </div>
    <div class="card">
      <h2>วิธีจ่ายเงิน</h2>
      <label class="pay-opt"><input type="radio" name="pay" value="promptpay" checked><span><b>โอนพร้อมเพย์ตอนนี้</b><br><span class="small muted">สแกน QR แล้วแนบสลิปภายใน 30 นาที ร้านเริ่มทำเมื่อได้รับสลิป</span></span></label>
      <label class="pay-opt"><input type="radio" name="pay" value="cash"><span><b>จ่ายเงินสดตอนรับของ</b><br><span class="small muted">ร้านจะกดรับออเดอร์ก่อน ดูสถานะได้ในหน้าออเดอร์</span></span></label>
      <div class="err" id="err" hidden></div>
    </div>
    <div class="bar"><div class="in"><div class="sum" id="sum"></div><button class="btn" id="send">ไปจ่ายเงิน →</button></div></div>`;

  const update = () => {
    let n = 0, t = 0;
    for (const m of menu) { n += qty[m.id]; t += qty[m.id] * m.price; document.getElementById('q' + m.id).textContent = qty[m.id]; }
    app.querySelectorAll('[data-minus]').forEach((b) => (b.disabled = qty[b.dataset.minus] <= 0));
    document.getElementById('sum').innerHTML = n ? `${n} ชิ้น<br><b>${baht(t)} บาท</b>` : '<span class="muted">ยังไม่ได้เลือก</span>';
    document.getElementById('send').disabled = !n;
  };
  app.querySelectorAll('[data-plus]').forEach((b) => (b.onclick = () => { if (qty[b.dataset.plus] < 100) qty[b.dataset.plus]++; update(); }));
  app.querySelectorAll('[data-minus]').forEach((b) => (b.onclick = () => { if (qty[b.dataset.minus] > 0) qty[b.dataset.minus]--; update(); }));
  update();

  document.getElementById('send').onclick = submit;
  app.querySelectorAll('input[name="pay"]').forEach((r) => (r.onchange = () => { document.getElementById('send').textContent = r.value === 'cash' ? 'สั่งเลย →' : 'ไปจ่ายเงิน →'; }));
}

async function submit() {
  const $ = (id) => document.getElementById(id);
  const err = $('err'), btn = $('send');
  const showErr = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  err.hidden = true;
  const name = $('name').value.trim(), contact = $('contact').value.trim();
  if (!name) return showErr('กรุณาใส่ชื่อ');
  if (!contact) return showErr('กรุณาใส่ชื่อ LINE หรือเบอร์โทร ให้ร้านติดต่อกลับได้');
  const items = menu.filter((m) => qty[m.id] > 0).map((m) => ({ id: m.id, qty: qty[m.id] }));
  const place = $('place').value.trim(), note = $('note').value.trim(), time = $('time').value.trim(), date = $('date').value;
  const pay = document.querySelector('input[name="pay"]:checked')?.value || 'promptpay';
  if (!(await review({ items, name, contact, date, time, place, note, pay }))) return;
  btn.disabled = true; btn.textContent = 'กำลังส่ง…';
  const { data, error } = await db.rpc('place_order', {
    p_customer: name, p_contact: contact, p_pickup_date: $('date').value, p_pickup_time: $('time').value.trim(),
    p_note: [place && `ที่อยู่/จุดรับ: ${place}`, note].filter(Boolean).join(' • '), p_items: items, p_pay: pay,
  });
  if (error) { btn.disabled = false; btn.textContent = 'ไปจ่ายเงิน →'; return showErr(error.message || 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง'); }
  history.replaceState(null, '', '?o=' + data.token);
  showOrder(data.token);
}

// หน้าต่างให้ลูกค้าเช็คออเดอร์ก่อนกดยืนยัน คืน true ถ้ากดยืนยัน
function review({ items, name, contact, date, time, place, note, pay }) {
  return new Promise((resolve) => {
    const lines = items.map((i) => { const m = menu.find((x) => x.id === i.id); return { name: m.name, qty: i.qty, sub: i.qty * m.price }; });
    const total = lines.reduce((t, l) => t + l.sub, 0), n = lines.reduce((t, l) => t + l.qty, 0);
    const box = document.createElement('div');
    box.className = 'modal';
    box.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rvT">
      <h2 id="rvT">เช็คออเดอร์ก่อนยืนยัน</h2>
      <table>${lines.map((l) => `<tr><td>${esc(l.name)} ×${l.qty}</td><td class="num">${baht(l.sub)}</td></tr>`).join('')}
        <tr><td><b>รวม ${n} ชิ้น</b></td><td class="num"><b>${baht(total)} บาท</b></td></tr></table>
      <p class="small"><b>รับ</b> ${esc(dateLabel(date))}${time ? ' ' + esc(time) : ''}${place ? `<br><b>ที่อยู่/จุดรับ</b> ${esc(place)}` : ''}<br><b>ชื่อ</b> ${esc(name)} • ${esc(contact)}${note ? `<br><b>หมายเหตุ</b> ${esc(note)}` : ''}<br><b>จ่ายเงิน</b> ${pay === 'cash' ? 'เงินสดตอนรับของ' : 'โอนพร้อมเพย์ตอนนี้'}</p>
      <p class="small muted">${pay === 'cash' ? 'กดยืนยันแล้วออเดอร์จะส่งถึงร้าน ร้านกดรับออเดอร์แล้วหน้าออเดอร์จะขึ้นว่ายืนยันแล้ว' : `กดยืนยันแล้วจะได้ QR พร้อมเพย์ยอด ${baht(total)} บาท โอนแล้วแนบสลิปภายใน 30 นาที ร้านถึงจะเริ่มทำ`}</p>
      <button class="btn block" id="rvOk">${pay === 'cash' ? 'ยืนยันสั่ง' : 'ยืนยันสั่ง และไปจ่ายเงิน'}</button>
      <button class="btn ghost block" id="rvBack">กลับไปแก้</button>
    </div>`;
    document.body.appendChild(box);
    const close = (v) => { box.remove(); resolve(v); };
    box.querySelector('#rvOk').onclick = () => close(true);
    box.querySelector('#rvBack').onclick = () => close(false);
    box.onclick = (e) => { if (e.target === box) close(false); };
    box.querySelector('#rvOk').focus();
  });
}

// ---------- หน้าจ่ายเงิน / สถานะออเดอร์ ----------
let pollTimer = null, tickTimer = null;
async function showOrder(token) {
  clearTimeout(pollTimer); clearInterval(tickTimer);
  document.querySelector('.bar')?.remove();
  const { data: o, error } = await db.rpc('order_status', { p_token: token });
  if (error || !o) {
    app.innerHTML = `<div class="card center"><p>ไม่พบออเดอร์นี้</p><a class="btn block" href="./">สั่งใหม่</a></div>`;
    return;
  }
  const when = `${dateLabel(o.pickup_date)}${o.pickup_time ? ' ' + esc(o.pickup_time) : ''}`;
  const table = `<table>${(o.items || []).map((l) => `<tr><td>${esc(l.name)} ×${l.qty}</td><td class="num">${baht(l.sub)}</td></tr>`).join('')}
    <tr><td><b>รวม</b></td><td class="num"><b>${baht(o.total)} บาท</b></td></tr></table>`;
  const lineSummary = `ออเดอร์ #${o.id}\nชื่อ: ${o.customer}\nรับ: ${dateLabel(o.pickup_date)}${o.pickup_time ? ' ' + o.pickup_time : ''}\n${(o.items || []).map((l) => `${l.name} ×${l.qty}`).join('\n')}\nรวม ${baht(o.total)} บาท\n${location.href}`;
  const lineBtn = `<a class="btn line block" href="https://line.me/R/oaMessage/@830dlfjy/?${encodeURIComponent(lineSummary)}">ทักแชทร้านใน LINE</a>`;
  const keep = `<p class="center small muted">เก็บลิงก์หน้านี้ไว้ (บุ๊กมาร์กหรือแคปหน้าจอ) เปิดดูสถานะออเดอร์ได้ตลอด</p>`;

  const slipCard = (title) => `<div class="card" id="slipCard">
        <h2>${title}</h2>
        <div id="slipPick"><label class="btn block" for="slip">📎 เลือกรูปสลิป</label></div>
        <div id="slipPrev" hidden>
          <img id="slipImg" class="slip-img" alt="รูปสลิปที่เลือก">
          <button class="btn block" id="slipSend">ยืนยันส่งสลิป</button>
          <label class="btn ghost block" for="slip">เปลี่ยนรูป</label>
        </div>
        <input type="file" id="slip" accept="image/*" hidden>
        <p class="small muted">ใช้รูปสลิปที่แอปธนาคารบันทึกให้ (ต้องเห็น QR บนสลิป) ระบบจะเช็คว่าเป็นสลิปจริงและไม่เคยใช้มาก่อน</p>
        <div class="err" id="err" hidden></div>
      </div>`;
  if (o.pay === 'expired') {
    app.innerHTML = `
      <div class="card center"><div class="ok-icon">⌛</div><h2>หมดเวลาโอน</h2>
        <p class="small">ออเดอร์ #${o.id} ไม่ได้แนบสลิปภายใน 30 นาที ระบบเลยยกเลิกให้แล้ว</p>
        <p class="small muted">ถ้ายังไม่ได้โอน <a href="./">สั่งใหม่ได้ที่นี่</a></p></div>
      ${slipCard('โอนไปแล้ว? แนบสลิปตรงนี้ ร้านจะเปิดออเดอร์คืนให้')}
      <div class="card small">${table}<p>รับ${esc(when)}</p></div>
      ${lineBtn}${keep}`;
    bindSlip(token);
    return;
  }
  if (o.pay === 'awaiting') {
    app.innerHTML = `
      <div class="card center">
        <h2>ออเดอร์ #${o.id} • จ่าย ${baht(o.total)} บาท</h2>
        <div class="pp-head">Thai QR Payment · PromptPay</div>
        <canvas id="qr" class="qr" width="240" height="240" aria-label="QR พร้อมเพย์ ${baht(o.total)} บาท"></canvas>
        <div class="amount">${baht(o.total)} บาท</div>
        <p class="small">สแกนด้วยแอปธนาคารไหนก็ได้ ยอดใส่ไว้ให้แล้ว<br>จ่ายบนมือถือเครื่องนี้: กด "บันทึก QR" แล้วเปิดรูปในแอปธนาคาร</p>
        <a class="btn ghost block" id="saveQr" download="khaopan-order-${o.id}.png">บันทึก QR</a>
        <p class="small muted" id="left"></p>
      </div>
      ${slipCard('โอนแล้ว แนบสลิปตรงนี้')}
      <div class="card small">${table}<p>รับ${esc(when)}</p></div>
      ${lineBtn}${keep}`;
    const mod = await import('https://esm.sh/qrcode@1.5.4');
    const QR = mod.default || mod;
    const cv = document.getElementById('qr');
    await QR.toCanvas(cv, o.qr, { width: 240, margin: 1, errorCorrectionLevel: 'M' });
    document.getElementById('saveQr').href = cv.toDataURL('image/png');
    const left = document.getElementById('left');
    const tick = () => {
      const ms = new Date(o.expires_at) - Date.now();
      if (ms <= 0) { clearInterval(tickTimer); showOrder(token); return; }
      const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
      left.textContent = `แนบสลิปภายใน ${m}:${String(s).padStart(2, '0')} นาที`;
    };
    tick(); tickTimer = setInterval(tick, 1000);
    bindSlip(token);
    return;
  }

  const states = {
    cash_wait: ['📨', 'ส่งออเดอร์ถึงร้านแล้ว', 'รอร้านรับออเดอร์', 'wait', 'จ่ายเงินสดตอนรับของ ร้านกดรับออเดอร์แล้วหน้านี้จะเปลี่ยนเป็น ✅ เอง'],
    slip: ['🧾', 'ได้รับสลิปแล้ว', 'รอร้านเช็คยอด', 'wait', 'ร้านเช็คยอดแล้วจะกดยืนยัน หน้านี้จะเปลี่ยนเป็น ✅ เอง'],
    cash: ['✅', 'ร้านรับออเดอร์แล้ว', `จ่ายเงินสด ${baht(o.total)} บาท ตอนรับ`, 'ok', 'เตรียมเงินสดไว้ตอนมารับของได้เลย'],
    paid: ['✅', 'ร้านยืนยันแล้ว', `ชำระแล้ว ${baht(o.total)} บาท`, 'ok', 'ร้านได้รับเงินแล้ว เตรียมทำให้ตามวันรับ'],
    cancelled: ['❌', 'ออเดอร์นี้ถูกยกเลิก', 'ยกเลิก', 'bad', 'ถ้ามีคำถามทักแชทร้านได้เลย'],
  };
  let [icon, title, tag, cls, sub] = states[o.pay] || states.slip;
  if (o.status === 'picked') [icon, title, tag, cls, sub] = ['🍙', 'รับของแล้ว ขอบคุณครับ', 'เสร็จสิ้น', 'ok', ''];
  else if (o.status === 'cancelled') [icon, title, tag, cls, sub] = states.cancelled;
  app.innerHTML = `
    <div class="card">
      <div class="ok-icon">${icon}</div>
      <h2 class="center">${title}</h2>
      <p class="center small muted">ออเดอร์ #${o.id} • <span class="tag ${cls}">${tag}</span></p>
      ${table}
      <p class="small">รับ${esc(when)}</p>
      ${sub ? `<p class="small muted">${sub}</p>` : ''}
    </div>
    ${lineBtn}${keep}
    <p class="center"><a href="./" class="small">สั่งเพิ่มอีกออเดอร์</a></p>`;
  if ((o.pay === 'slip' || o.pay === 'cash_wait') && o.status !== 'cancelled') pollTimer = setTimeout(() => showOrder(token), 20000);
}

// ย่อรูปเป็น JPEG ไม่เกิน 1000px (ไฟล์เล็ก ส่งเร็ว และเซิร์ฟเวอร์อ่าน QR ได้)
async function toJpeg(file) {
  try {
    const bm = await createImageBitmap(file);
    const k = Math.min(1, 1000 / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    return b ? new File([b], 'slip.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

function bindSlip(token) {
  const $ = (id) => document.getElementById(id);
  let picked = null;
  $('slip').onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    picked = f; $('err').hidden = true;
    $('slipImg').src = URL.createObjectURL(f);
    $('slipPick').hidden = true; $('slipPrev').hidden = false;
    $('slipSend').disabled = false; $('slipSend').textContent = 'ยืนยันส่งสลิป';
    e.target.value = '';
  };
  $('slipSend').onclick = async () => {
    if (!picked) return;
    const btn = $('slipSend'), err = $('err');
    btn.disabled = true; btn.textContent = 'กำลังตรวจสลิป…'; err.hidden = true;
    const fd = new FormData(); fd.append('token', token); fd.append('file', await toJpeg(picked));
    try {
      const r = await fetch(SLIP_FN, { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง');
      showOrder(token);
    } catch (e) {
      btn.disabled = false; btn.textContent = 'ยืนยันส่งสลิป';
      err.innerHTML = `${esc(e.message)}<br><span class="muted">ถ้าแน่ใจว่าเป็นสลิปจริงแต่ส่งไม่ผ่าน กด "ทักแชทร้านใน LINE" ด้านล่างแล้วส่งสลิปในแชทได้เลย</span>`;
      err.hidden = false;
    }
  };
}

load();
