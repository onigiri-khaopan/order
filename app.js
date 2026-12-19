import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
const app = document.getElementById('app');
const LINE_OA = 'https://line.me/R/ti/p/@830dlfjy';
const DEPOSIT_FROM = 10;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baht = (v) => Number(v).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const dateLabel = (iso) => { const [y, m, d] = iso.split('-').map(Number); const dow = new Date(y, m - 1, d).getDay(); return `วัน${TH_DAYS[dow]}ที่ ${d} ${TH_MONTHS[m - 1]}`; };
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };

let menu = [], qty = {}, minDate = '';

async function load() {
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
      <ul class="rules"><li>สั่งก่อน 20:00 รับได้วันถัดไป</li><li>สั่ง ${DEPOSIT_FROM} ชิ้นขึ้นไป ขอมัดจำ 50% ร้านจะทักไปแจ้งเลขบัญชี</li></ul>
    </div>
    <div class="card">
      <h2>ข้อมูลผู้สั่ง</h2>
      <label for="name">ชื่อ</label>
      <input id="name" maxlength="60" autocomplete="name">
      <label for="contact">ชื่อ LINE หรือเบอร์โทร</label>
      <input id="contact" maxlength="60" placeholder="ไว้ให้ร้านติดต่อกลับ">
      <label for="note">หมายเหตุ (ถ้ามี)</label>
      <input id="note" maxlength="100">
      <div class="err" id="err" hidden></div>
    </div>
    <div class="bar"><div class="in"><div class="sum" id="sum"></div><button class="btn" id="send">ส่งออเดอร์</button></div></div>`;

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
  const place = $('place').value.trim(), note = $('note').value.trim();
  btn.disabled = true; btn.textContent = 'กำลังส่ง…';
  const { data, error } = await db.rpc('place_order', {
    p_customer: name, p_contact: contact, p_pickup_date: $('date').value, p_pickup_time: $('time').value.trim(),
    p_note: [place && `ที่อยู่/จุดรับ: ${place}`, note].filter(Boolean).join(' • '), p_items: items,
  });
  if (error) { btn.disabled = false; btn.textContent = 'ส่งออเดอร์'; return showErr(error.message || 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง'); }
  done(data, items, name, $('time').value.trim());
}

function done(res, items, name, time) {
  const lines = items.map((i) => { const m = menu.find((x) => x.id === i.id); return { name: m.name, qty: i.qty, sub: i.qty * m.price }; });
  const summary = `ออเดอร์ #${res.id}\nชื่อ: ${name}\nรับ: ${dateLabel(res.pickup_date)}${time ? ' ' + time : ''}\n${lines.map((l) => `${l.name} ×${l.qty}`).join('\n')}\nรวม ${baht(res.total)} บาท`;
  document.querySelector('.bar')?.remove();
  app.innerHTML = `
    <div class="card">
      <div class="ok-icon">✅</div>
      <h2 class="center">ส่งออเดอร์แล้ว</h2>
      <p class="center muted small">เลขออเดอร์ #${res.id} • ร้านจะทักกลับเพื่อยืนยันใน LINE</p>
      <table>${lines.map((l) => `<tr><td>${esc(l.name)} ×${l.qty}</td><td class="num">${baht(l.sub)}</td></tr>`).join('')}
        <tr><td><b>รวม</b></td><td class="num"><b>${baht(res.total)} บาท</b></td></tr></table>
      <p class="small">รับ${esc(dateLabel(res.pickup_date))}${time ? ' ' + esc(time) : ''}</p>
      ${res.pieces >= DEPOSIT_FROM ? `<p class="small">ออเดอร์นี้ ${res.pieces} ชิ้น ขอมัดจำ 50% (${baht(res.total / 2)} บาท) ร้านจะส่งเลขบัญชีให้ในแชท</p>` : ''}
    </div>
    <a class="btn line block" href="https://line.me/R/oaMessage/@830dlfjy/?${encodeURIComponent(summary)}">ส่งสรุปออเดอร์ให้ร้านใน LINE</a>
    <p class="center small muted">กดแล้วแชทร้านจะเปิดพร้อมข้อความสรุป กดส่งได้เลย ร้านจะยืนยันได้เร็วขึ้น</p>
    <p class="center"><a href="./" class="small">สั่งเพิ่มอีกออเดอร์</a></p>`;
}

load();
