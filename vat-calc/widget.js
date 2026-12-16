const M = Modifier, P = ColorProvider, middle = Alignment.CenterVertically;
// an old scientific calculator: charcoal body, greenish LCD with dark digits, keys with a darker lip, orange function keys
const K = { ground: P("#3B3E44", "#26282C"), ink: P("#FFFFFF", "#F2F2F2"), soft: P("#F0B866", "#E8AE5A"), key: P("#5A5E66", "#44474D"), lip: P("#25272B", "#141518"), op: P("#767B84", "#5B5F67"), accent: P("#F0A23B", "#E39532"), onAccent: P("#2A1A05", "#2A1A05"), red: P("#C8432F", "#B53A28"),
  lcd: P("#C7D1B0", "#A9B394"), lcdInk: P("#1F2A1A", "#121A0E"), lcdSoft: P("#3F4C36", "#2D3826"), bezel: P("#1E2023", "#0F1012") };
const RATE = 0.18, PCT = "18%";
const Ltr = (...n) => CompositionLocalProvider(LocalLayoutDirection.provides(LayoutDirection.Ltr), ...n);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const disc = (icon, says, onClick, fill, ink, m = M, size = 40, enabled = true) => FilledIconButton(m.size(size), { onClick, enabled, colors: IconButtonDefaults.filledIconButtonColors({ containerColor: fill, contentColor: ink }) }, Icon(icon, M.size(20), { bold: true, contentDescription: says }));
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);

// NUMBERS
const SYM = { "+": "+", "-": "−", "*": "×", "/": "÷" }, SAYS = { "+": "ועוד", "-": "פחות", "*": "כפול", "/": "חלקי" };
const num = e => parseFloat(e) || 0;
const r2 = v => Math.round(v * 100) / 100;
const clean = v => { if (!Number.isFinite(v)) return null; const r = Math.round(Number(v.toPrecision(10)) * 1e6) / 1e6; return Math.abs(r) >= 1e10 ? null : r; };
const toEntry = v => { const t = Number(v.toPrecision(12)).toFixed(6).replace(/\.?0+$/, ""); return t === "-0" ? "0" : t; };
const show = e => { const neg = e.startsWith("-"), [i, f] = e.replace("-", "").split("."); return (neg ? "-" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f !== undefined ? "." + f : ""); };
const money = v => show(r2(v).toFixed(2).replace(/\.00$/, ""));
const calc = (a, o, b) => o === "+" ? a + b : o === "-" ? a - b : o === "*" ? a * b : b === 0 ? NaN : a / b;
const evaluate = text => {
  const t = text.replace(/[,\s₪]/g, "").replace(/[×xX]/g, "*").replace(/[÷:]/g, "/").replace(/[−–]/g, "-");
  if (!/^-?\d*\.?\d+([-+*/]-?\d*\.?\d+)*$/.test(t)) throw new Error("לא מספר");
  const toks = []; let i = 0;
  while (i < t.length) { const m = /^-?\d*\.?\d+/.exec(t.slice(i)); toks.push(+m[0]); i += m[0].length; if (i < t.length) toks.push(t[i++]); }
  const vals = [toks[0]], ops = [];
  for (let k = 1; k < toks.length; k += 2) { const o = toks[k], b = toks[k + 1]; if (o === "*" || o === "/") vals.push(calc(vals.pop(), o, b)); else { ops.push(o); vals.push(b); } }
  let r = vals[0]; ops.forEach((o, j) => { r = calc(r, o, vals[j + 1]); });
  return { r, steps: toks.length > 1 ? toks.map(x => typeof x === "number" ? show(toEntry(x)) : SYM[x]).join(" ") : "" };
};
const START = { entry: "0", acc: null, op: null, fresh: false, note: "", vat: null };
const fail = (s, why) => Object.assign(s, START, { fresh: true, note: why });
const pending = s => (s.op === null || s.acc === null ? num(s.entry) : s.fresh ? s.acc : clean(calc(s.acc, s.op, num(s.entry))));

widget = {
  initialState: { ...START },
  actions: {
    key(ctx, a) { const s = ctx.state, d = a.d;
      if (s.fresh || (s.entry === "0" && d !== ".")) { if (!s.op) s.note = ""; s.entry = d === "." ? "0." : d; s.fresh = false; s.vat = null; return; }
      if (d === "." && s.entry.includes(".")) return;
      if (s.entry.replace(/[-.]/g, "").length >= 9) return;
      s.entry += d; },
    op(ctx, a) { const s = ctx.state, v = pending(s);
      if (v === null || Number.isNaN(v)) return void fail(s, "שגיאה");
      Object.assign(s, { acc: v, op: a.o, entry: toEntry(v), fresh: true, note: show(toEntry(v)) + " " + SYM[a.o], vat: null }); },
    eq(ctx) { const s = ctx.state; if (!s.op) return;
      const b = num(s.entry), r = clean(calc(s.acc, s.op, b));
      if (r === null) return void fail(s, s.op === "/" && b === 0 ? "אין חלוקה ב־0" : "מספר גדול מדי");
      Object.assign(s, { note: show(toEntry(s.acc)) + " " + SYM[s.op] + " " + show(s.entry) + " =", entry: toEntry(r), acc: null, op: null, fresh: true, vat: null }); },
    back(ctx) { const s = ctx.state; if (s.fresh) return; const e = s.entry.slice(0, -1); s.entry = e === "" || e === "-" ? "0" : e; },
    clear(ctx) { Object.assign(ctx.state, START); },
    vat(ctx, a) { const s = ctx.state, v = pending(s);
      if (v === null || Number.isNaN(v)) return void fail(s, "שגיאה");
      const net = a.kind === "in" ? r2(v) : r2(v / (1 + RATE)), gross = a.kind === "in" ? r2(v * (1 + RATE)) : r2(v), out = a.kind === "in" ? gross : net;
      if (Math.abs(out) >= 1e10) return void fail(s, "מספר גדול מדי");
      Object.assign(s, { entry: toEntry(out), acc: null, op: null, fresh: true, note: "", vat: { kind: a.kind, net, tax: r2(gross - net), gross } }); },
    type(ctx, a) { const s = ctx.state, { r, steps } = evaluate(a.text), v = clean(r);
      if (v === null) throw new Error("לא ניתן לחשב");
      Object.assign(s, START, { entry: toEntry(v), fresh: true, note: steps ? (steps + " =").slice(0, 60) : "" }); },
  },
  leftOut: { small: ["key", "op", "eq", "back", "clear"], wide: ["key", "op", "eq", "back", "clear"], tall: ["key", "op", "eq", "back"], large: ["key", "op", "eq", "back"] },
  render(ctx) {
    const s = ctx.state, W = ctx.width, H = ctx.height, E = 16, fs = Math.min(ctx.fontScale, 1.3), g = 5, flat = H < 160;
    const headH = 32, lcdH = (most, meta) => (17 + (meta ? 17 : 0) + most * 1.2) * fs + 18;
    const kw5 = (W - 32 - 4 * g) / 5, recH = 3 * 36 * fs + 8, kh5 = (H - 32 - headH - 8 - lcdH(44, false) - 8 - recH - 3 * g) / 4;
    const kw4 = (W - 32 - 3 * g) / 4, kh4 = (H - 32 - headH - 8 - lcdH(44, true) - 10 - 4 * g) / 5;
    const startW = Math.max(130 * fs, W * 0.36), khW = (H - 16 - 3 * g) / 4, kwW = Math.min(72, (W - E - 20 - startW - 4 * g) / 5);
    const mode = flat ? "flat" : kw5 >= 40 && kh5 >= 32 ? "receipt" : kw4 >= 32 && kh4 >= 32 ? "stacked" : khW >= 32 && kwW >= 40 ? "side" : "compact";

    // the LCD: a flag for the VAT state, the number in dark monospaced digits, the last step under it
    const flag = narrow => s.vat ? (s.vat.kind === "in" ? (narrow ? "כולל" : "כולל מע״מ") : (narrow ? "ללא" : "ללא מע״מ")) : (narrow ? "מע״מ" : "מע״מ " + PCT);
    const meta = s.vat ? "מע״מ " + money(s.vat.tax) : s.note || "מוכן";
    const value = show(s.entry);
    const lcd = (most, narrow, withMeta, m = M, withFlag = true) => Box(m.fillMaxWidth().background(K.bezel, RoundedCornerShape(12)).padding(3).background(K.lcd, RoundedCornerShape(9)).padding({ horizontal: 6, vertical: 6 }),
      Column(M.fillMaxWidth(),
        withFlag ? Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(6) },
          say(flag(narrow), 13, FontWeight.Bold, K.lcdInk), Spacer(M.weight(1)), s.op && s.fresh ? Ltr(say(SYM[s.op], 13, FontWeight.Bold, K.lcdInk)) : null) : null,
        Ltr(Text(value, M.fillMaxWidth(), { fontSize: most, fontWeight: FontWeight.Bold, fontFamily: FontFamily.Monospace, color: K.lcdInk, letterSpacing: 0, maxLines: 1, textAlign: TextAlign.End, autoSize: TextAutoSize.StepBased({ minFontSize: 8, maxFontSize: most }) })),
        withMeta ? Ltr(Text(meta, M.fillMaxWidth(), { fontSize: 13, color: K.lcdSoft, letterSpacing: 0, maxLines: 1, textAlign: TextAlign.End, autoSize: TextAutoSize.StepBased({ minFontSize: 9, maxFontSize: 13 }) })) : null));
    const typeDisc = (size = 32) => disc("edit", "הקלדת מספר", action("type"), K.accent, K.onAccent, M, size);
    const head = (narrow, withC) => Row(M.fillMaxWidth().height(headH), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) },
      narrow ? null : say("מחשבון מע״מ", 13, FontWeight.Bold, K.soft), Spacer(M.weight(1)), withC ? disc("x", "ניקוי", action("clear"), K.red, K.ink, M, 32) : null, typeDisc());

    // a key: a face over a darker lip, as on an old calculator
    const keyOf = id => {
      if (/^[0-9.]$/.test(id)) return { t: id, act: action("key", { d: id }), fill: K.key, ink: K.ink };
      if (SYM[id]) return { t: SYM[id], act: action("op", { o: id }), fill: K.op, ink: K.ink, says: SAYS[id] };
      if (id === "eq") return { t: "=", act: action("eq"), fill: K.op, ink: K.ink, says: "שווה" };
      if (id === "C") return { t: "AC", act: action("clear"), fill: K.red, ink: K.ink, says: "ניקוי" };
      if (id === "back") return { icon: "arrowBendUpLeft", act: action("back"), fill: K.key, ink: K.ink, says: "מחיקת ספרה" };
      return { t: id === "in" ? "+מע״מ" : "−מע״מ", act: action("vat", { kind: id }), fill: K.accent, ink: K.onAccent, small: true, says: id === "in" ? "כולל מע״מ" : "ללא מע״מ" };
    };
    const cell = (id, w, h) => { const k = keyOf(id);
      return Box(M.size(w, h).clip(RoundedCornerShape(8)).background(K.lip).clickable(k.act).semantics(k.says ? { contentDescription: k.says } : {}), { contentAlignment: Alignment.TopCenter },
        Box(M.fillMaxWidth().height(h - 3).background(k.fill, RoundedCornerShape(8)), { contentAlignment: Alignment.Center },
          k.icon ? Icon(k.icon, M.size(20), { tint: k.ink, bold: true }) : say(k.small && w < 48 ? k.t.slice(0, 1) + "\n" + k.t.slice(1) : k.t, k.small ? 13 : 20, k.small ? FontWeight.Bold : FontWeight.SemiBold, k.ink, M, k.small ? { maxLines: 2, textAlign: TextAlign.Center, autoSize: TextAutoSize.StepBased({ minFontSize: 9, maxFontSize: 13 }) } : {}))); };
    const grid = (rows, w, h) => Ltr(Column({ verticalArrangement: Arrangement.spacedBy(g) }, rows.map(r => Row({ horizontalArrangement: Arrangement.spacedBy(g) }, r.map(id => cell(id, w, h))))));
    const L4 = [["C", "back", "/", "*"], ["7", "8", "9", "-"], ["4", "5", "6", "+"], ["1", "2", "3", "eq"], ["0", ".", "in", "out"]];
    const L5 = [["7", "8", "9", "/", "back"], ["4", "5", "6", "*", "C"], ["1", "2", "3", "-", "in"], ["0", ".", "eq", "+", "out"]];

    // the printout under the LCD: the value with and without VAT, the result lit
    const v = num(s.entry);
    const lines = s.vat ? [["לפני מע״מ", s.vat.net, s.vat.kind === "out"], ["מע״מ " + PCT, s.vat.tax, false], ["כולל מע״מ", s.vat.gross, s.vat.kind === "in"]]
      : [["כולל מע״מ", v * (1 + RATE), false], ["ללא מע״מ", v / (1 + RATE), false], ["מע״מ " + PCT, v * RATE, false]];
    const receipt = (wideRows, m) => Column(m, { verticalArrangement: Arrangement.SpaceEvenly }, lines.map(([t, n, lit], i) => [
      i ? HorizontalDivider({ thickness: 1, color: K.key }) : null,
      wideRows ? Row(M.fillMaxWidth().heightIn({ min: 34 }), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) },
          say(t, 15, FontWeight.SemiBold, lit ? K.soft : K.ink, M.weight(1)),
          Box(M.width(Math.min(170, (W - 2 * E) * 0.58)).heightIn({ min: 30 }).background(lit ? K.accent : K.lip, RoundedCornerShape(6)).padding({ horizontal: 6 }), { contentAlignment: Alignment.Center }, Ltr(say(money(n), 15, FontWeight.Bold, lit ? K.onAccent : K.ink, M, { fontFamily: FontFamily.Monospace, autoSize: TextAutoSize.StepBased({ minFontSize: 9, maxFontSize: 15 }) }))))
        : Column(M.fillMaxWidth().padding({ vertical: 4 }), say(t, 13, FontWeight.Normal, lit ? K.soft : K.ink), Ltr(say(money(n), 15, FontWeight.Bold, lit ? K.soft : K.ink, M.fillMaxWidth(), { fontFamily: FontFamily.Monospace, textAlign: TextAlign.End, autoSize: TextAutoSize.StepBased({ minFontSize: 9, maxFontSize: 15 }) })))]));

    // short: a + or − sign, the LCD flag beside says VAT
    const vatBtn = (kind, short, m, high = 40) => Box(m.heightIn({ min: high }).clip(RoundedCornerShape(8)).background(K.lip).clickable(action("vat", { kind })).semantics({ contentDescription: kind === "in" ? "כולל מע״מ" : "ללא מע״מ" }), { contentAlignment: Alignment.TopCenter },
      Box(M.fillMaxWidth().heightIn({ min: high - 3 }).background(K.accent, RoundedCornerShape(8)), { contentAlignment: Alignment.Center },
        short ? Icon(kind === "in" ? "add" : "minus", M.size(20), { tint: K.onAccent, bold: true }) : say(kind === "in" ? "כולל מע״מ" : "ללא מע״מ", 15, FontWeight.Bold, K.onAccent, M.padding({ horizontal: 6 }))));

    let body;
    if (mode === "flat") {
      body = Row(M.fillMaxSize().padding({ start: E, end: 12, vertical: 8 }), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) },
        lcd(28, true, false, M.weight(1)),
        vatBtn("in", W < 400, W < 400 ? M.width(40) : M.widthIn({ min: 56 })), vatBtn("out", W < 400, W < 400 ? M.width(40) : M.widthIn({ min: 56 })), typeDisc(36));
    } else if (mode === "receipt") {
      body = Column(M.fillMaxSize().padding({ vertical: 16 }),
        Column(M.padding({ horizontal: E }), head(false, false), Spacer(M.height(8)), lcd(44, false, false)),
        receipt(W - 2 * E >= 200, M.weight(1).padding({ horizontal: E, vertical: 4 })),
        Box(M.fillMaxWidth().padding({ horizontal: 16 }), { contentAlignment: Alignment.Center }, grid(L5, kw5, Math.min(kh5, 56))));
    } else if (mode === "stacked") {
      body = Column(M.fillMaxSize().padding({ vertical: 16 }),
        Column(M.padding({ horizontal: E }), head(W - 2 * E < 150, false), Spacer(M.height(8)), lcd(44, W - 2 * E < 150, true)),
        Spacer(M.weight(1)),
        Box(M.fillMaxWidth().padding({ horizontal: 16 }), { contentAlignment: Alignment.Center }, grid(L4, kw4, kh4)));
    } else if (mode === "side") {
      body = Row(M.fillMaxSize().padding({ start: E, end: 8, vertical: 8 }), { horizontalArrangement: Arrangement.spacedBy(12) },
        Column(M.weight(1).fillMaxHeight().padding({ vertical: 8 }), head(true, false), Spacer(M.weight(1)), lcd(40, true, false), Spacer(M.weight(1))),
        Box(M.fillMaxHeight(), { contentAlignment: Alignment.Center }, grid(L5, kwW, khW)));
    } else {
      const inner = W - 2 * E, narrow = inner < 150, short = (inner - 8) / 2 < 86 * fs, low = H < 180;
      const top = narrow ? Row(M.fillMaxWidth().height(headH), { verticalAlignment: middle }, disc("x", "ניקוי", action("clear"), K.red, K.ink, M, 32), Spacer(M.weight(1)), typeDisc())
        : Row(M.fillMaxWidth().height(headH), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) }, say(flag(false), 13, FontWeight.Bold, K.soft), Spacer(M.weight(1)), disc("x", "ניקוי", action("clear"), K.red, K.ink, M, 32), typeDisc());
      body = Column(M.fillMaxSize().padding({ horizontal: E, vertical: low ? 8 : 16 }),
        top, Spacer(M.height(low ? 4 : 8)), lcd(34, narrow, !low, M, narrow && !low),
        H >= 340 && !narrow ? receipt(inner >= 200, M.weight(1).padding({ vertical: 8 })) : Spacer(M.weight(1)),
        Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(8) }, vatBtn("in", short, M.weight(1), low ? 36 : 40), vatBtn("out", short, M.weight(1), low ? 36 : 40)));
    }
    return CompositionLocalProvider(LocalLayoutDirection.provides(LayoutDirection.Rtl),
      MaterialTheme({ colorScheme: { primary: K.accent, onPrimary: K.onAccent } }, Surface({ color: K.ground, contentColor: K.ink }, body)));
  },
};
