(() => {
  "use strict";

  const encoder = new TextEncoder();
  const currency = new Intl.NumberFormat("pt-BR", {style: "currency", currency: "BRL"});
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character =>
    ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[character]);
  const downloadName = name => String(name || "entrega").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 100).replace(/^-|-$/g, "") || "entrega";
  const accentOf = draft => /^#[a-f0-9]{6}$/i.test(draft.brand?.color) ? draft.brand.color : "#9c765b";
  const bannerDisplayFace = '"Bodoni 72", "Didot", Georgia, serif';

  function horizontalFocus(design) {
    if (design?.position === "esquerda") return 0;
    if (design?.position === "direita") return 1;
    return 0.5;
  }

  function productText(value, draft) {
    const text = String(value || "");
    if (draft.priceVisible !== false) return text;
    if (typeof window.AgencyTasks?.hideAmounts === "function") return window.AgencyTasks.hideAmounts(text);
    // An independently loaded exporter can safely omit a price-bearing legacy field.
    return /R\$\s*[\d.,]*\d|\b\d+(?:[.,]\d+)?\s+reais\b/i.test(text) ? "" : text;
  }

  function externalLink(value) {
    try {
      const parsed = new URL(value);
      return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : "";
    } catch { return ""; }
  }

  function canvas(size) {
    const element = document.createElement("canvas");
    element.width = element.height = size;
    return element;
  }

  function loadImage(source) {
    return new Promise(resolve => {
      if (!source) return resolve(null);
      const inline = /^data:image\/(?:png|jpe?g|webp);base64,/i.test(source);
      if (!inline && !externalLink(source)) return resolve(null);
      const image = new Image();
      const finish = result => {
        clearTimeout(timer);
        image.onload = image.onerror = null;
        resolve(result);
      };
      const timer = setTimeout(() => finish(null), 6000);
      image.crossOrigin = "anonymous";
      image.referrerPolicy = "no-referrer";
      image.onload = () => finish(image.naturalWidth && image.naturalHeight ? image : null);
      image.onerror = () => finish(null);
      image.src = source;
    });
  }

  function embeddedJpeg(image) {
    if (!image) return "";
    const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
    const output = document.createElement("canvas");
    output.width = Math.max(1, Math.round(image.naturalWidth * scale));
    output.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = output.getContext("2d");
    ctx.fillStyle = "#f2eee8";
    ctx.fillRect(0, 0, output.width, output.height);
    ctx.drawImage(image, 0, 0, output.width, output.height);
    return output.toDataURL("image/jpeg", 0.91);
  }

  function paintCover(ctx, image, x, y, width, height, focus, verticalFocus = .5) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const sourceW = width / scale;
    const sourceH = height / scale;
    ctx.drawImage(image, (image.naturalWidth - sourceW) * focus, (image.naturalHeight - sourceH) * verticalFocus,
      sourceW, sourceH, x, y, width, height);
  }

  function wrapText(ctx, value, width) {
    const words = String(value || "").trim().split(/\s+/u);
    const lines = [];
    let line = "";
    for (const word of words) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
      // Product codes and user-supplied words may be longer than the layout.
      if (ctx.measureText(line).width > width) {
        let chunk = "";
        for (const letter of line) {
          if (chunk && ctx.measureText(chunk + letter).width > width) {
            lines.push(chunk);
            chunk = "";
          }
          chunk += letter;
        }
        line = chunk;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function textBlock(ctx, value, box, family, startSize, minSize, color, weight = "normal", balance = false) {
    let size = startSize;
    let lines;
    while (true) {
      ctx.font = weight + " " + size + "px " + family;
      lines = wrapText(ctx, value, box.w);
      if (lines.length * size * 1.18 <= box.h || size <= minSize) break;
      size -= 2;
    }
    const maxLines = Math.max(1, Math.floor(box.h / (size * 1.18)));
    if (balance && lines.length > 1 && lines.length <= maxLines) {
      // Balance short editorial headlines across the same number of lines.
      let low = Math.max(...String(value).split(/\s+/).map(word => ctx.measureText(word).width));
      let high = box.w;
      while (high-low > 2) {
        const middle = (low+high)/2;
        const candidate = wrapText(ctx,value,middle);
        if (candidate.length > lines.length) low = middle;
        else {high = middle; lines = candidate;}
      }
    }
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      let last = lines.at(-1);
      while (last.length && ctx.measureText(last + "…").width > box.w) last = last.slice(0, -1);
      lines[maxLines - 1] = last + "…";
    }
    ctx.fillStyle = color;
    ctx.textBaseline = "top";
    lines.forEach((line, i) => ctx.fillText(line, box.x, box.y + i * size * 1.18));
    return lines.length * size * 1.18;
  }

  function pngOf(surface) {
    return new Promise((resolve, reject) => surface.toBlob(blob =>
      blob ? resolve(blob) : reject(new Error("Não foi possível renderizar a imagem em PNG.")), "image/png"));
  }

  function avatarStyle(draft) {
    const background = accentOf(draft);
    const channels = background.slice(1).match(/../g).map(hex => {
      const value = parseInt(hex, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    const color = (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? "#000000" : "#ffffff";
    const name = String(draft.brand?.name || "").trim() || "O";
    const first = typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter("pt-BR").segment(name)[Symbol.iterator]().next().value.segment : Array.from(name)[0];
    return {initial:first.toLocaleUpperCase("pt-BR"), background, color};
  }

  function renderAvatar(draft, photo) {
    const output = canvas(1080);
    const ctx = output.getContext("2d");
    const {initial, background, color} = avatarStyle(draft);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 1080, 1080);
    if (photo) {
      paintCover(ctx, photo, 0, 0, 1080, 1080, horizontalFocus(draft.design));
    } else {
      ctx.font = "600 600px Arial, sans-serif";
      ctx.textAlign = "center";
      const metrics = ctx.measureText(initial);
      const baseline = 540 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
      ctx.fillStyle = color;
      ctx.fillText(initial, 540, baseline, 640);
    }
    return pngOf(output);
  }

  function bannerPalette(draft, treatment) {
    const accent = accentOf(draft);
    const channels = accent.slice(1).match(/../g).map(value => parseInt(value, 16));
    const mix = (base, strength) => "rgb(" + base.map((channel,i) =>
      Math.round(channel * (1 - strength) + channels[i] * strength)).join(",") + ")";
    const palette = {paper:mix([250,247,239],.07), ink:mix([22,28,31],.14),
      field:mix([31,39,44],.36), fold:mix([121,130,129],.62), edge:mix([223,212,184],.56)};
    if (treatment && draft.design?.bannerPalette === "ivory-graphite") {
      return {...palette,paper:"#f4f0e8",ink:"#282825"};
    }
    if (treatment && draft.design?.bannerPalette === "graphite-ivory") {
      return {...palette,paper:"#282825",ink:"#f4f0e8"};
    }
    return palette;
  }

  function fitBannerText(ctx, value, family, width, maxHeight, size, minSize) {
    let lines;
    for (;;) {
      ctx.font=size+"px "+family;
      lines=wrapText(ctx,value,width);
      if (lines.length*size*1.12<=maxHeight || size<=minSize) break;
      size-=2;
    }
    return {value, family, size, height:Math.min(maxHeight,lines.length*size*1.16)};
  }

  function bannerButtonWidth(ctx, label, available) {
    ctx.font="bold 28px Arial, sans-serif";
    return Math.max(234,Math.min(available,Math.ceil(ctx.measureText(label || "").width+71)));
  }

  function bannerTreatment(draft, image) {
    const treatment = draft.design?.bannerTreatment;
    if (treatment === "art-led") return treatment;
    return !image && ["type-led","rule-led"].includes(treatment) ? treatment : "";
  }

  function bannerLettering(ctx, value, {size, minimum, width, height, family, style = "normal", tracking = 0}) {
    if (!String(value ?? "").trim()) return {lines:[],height:0};
    let font, spacing, lines;
    for (;;) {
      font = style + " " + size + "px " + family;
      spacing = size * tracking + "px";
      ctx.font = font;
      if ("letterSpacing" in ctx) ctx.letterSpacing = spacing;
      lines = wrapText(ctx,value,width);
      if (lines.length * size * 1.16 <= height || size <= minimum) break;
      size -= 2;
    }
    const lineHeight = size * 1.16;
    const limit = Math.max(1,Math.floor(height / lineHeight));
    if (lines.length > limit) {
      lines = lines.slice(0,limit);
      let last = lines.at(-1);
      while (last && ctx.measureText(last + "…").width > width) last = last.slice(0,-1);
      lines[limit-1] = last + "…";
    }
    const inkWidth = Math.max(...lines.map(line => ctx.measureText(line).width));
    return {lines,font,spacing,lineHeight,inkWidth,height:lines.length * lineHeight};
  }

  function editorialBannerPlan(ctx, draft, treatment) {
    const ruled = treatment === "rule-led", illustrated = treatment === "art-led";
    const left = illustrated ? 108 : 112, right = illustrated ? 886 : 1808;
    const align = ruled || illustrated ? "left" : {"esquerda":"left","direita":"right","centro":"center"}[draft.design?.position] || "center";
    const anchor = align === "left" ? left : align === "right" ? right : 960;
    const solid = draft.design?.bannerCta === "solid";
    const outline = draft.design?.bannerCta === "outline";
    const family = bannerDisplayFace, contrast = "Arial, sans-serif";
    const brand = bannerLettering(ctx,draft.brand?.name,{size:illustrated ? 23 : 27,minimum:20,width:right-left,height:46,family:contrast,tracking:illustrated ? .04 : 0});
    const body = bannerLettering(ctx,draft.copy,{
      size:illustrated ? 32 : ruled ? 34 : 39,minimum:23,width:illustrated ? 680 : ruled ? 1050 : 930,height:ruled ? 100 : 115,family:contrast
    });
    const actionLabel = bannerLettering(ctx,draft.cta,{
      size:illustrated ? 27 : 30,minimum:24,width:580,height:42,family:contrast,tracking:illustrated ? .024 : .055
    });
    const hasFooter = actionLabel.lines.length || ruled && body.lines.length;
    const actionWidth = Math.ceil(actionLabel.inkWidth || 0) + (solid || outline ? 58 : 0);
    const actionX = ruled || align === "right" ? right-actionWidth : align === "left" ? left : anchor-actionWidth/2;
    const upper = brand.lines.length ? 137 : illustrated ? 66 : 84;
    const lower = hasFooter ? 527 : 636;
    const gap = !ruled && body.lines.length ? illustrated ? 20 : 26 : 0;
    const titleHeight = lower-upper-(ruled ? 0 : body.height)-gap;
    const titleText = String(draft.heading || draft.title || "").trim();
    const suffix = !ruled && typeof draft.design?.bannerEmphasis === "string" ? draft.design.bannerEmphasis.trim() : "";
    const front = suffix && titleText.endsWith(" "+suffix) ? titleText.slice(0,-suffix.length).trimEnd() : "";
    const titleStyle = {minimum:54,width:right-left,family,tracking:-.025};
    let title, emphasis;
    if (front && titleHeight >= (illustrated ? 210 : 240)) {
      const first = bannerLettering(ctx,front,{...titleStyle,size:illustrated ? 180 : 210,height:titleHeight*.53});
      const second = bannerLettering(ctx,suffix,{...titleStyle,size:illustrated ? 168 : 194,height:titleHeight*.47,style:"italic"});
      if (first.lines.length === 1 && first.lines[0] === front && second.lines.length === 1 && second.lines[0] === suffix) {
        title = first;
        emphasis = second;
      }
    }
    title ||= bannerLettering(ctx,titleText,{...titleStyle,size:illustrated ? 164 : ruled ? 184 : 230,height:titleHeight});
    const emphasisOffset = emphasis ? title.height - (illustrated ? 36 : 18) : 0;
    const headlineHeight = emphasis ? emphasisOffset+emphasis.height : title.height;
    const compositionHeight = headlineHeight + (ruled ? 0 : body.height) + gap;
    const titleY = upper + Math.max(0,(lower-upper-compositionHeight)/2);
    const bodyY = ruled ? 580 + Math.max(0,(68-body.height)/2) : titleY+headlineHeight+gap;
    const actionY = ruled ? 580 : Math.min(580,titleY+compositionHeight+46);
    return {
      left,right,align,anchor,ruled,brand,body,title,titleY,bodyY,hasFooter,solid,outline,
      emphasis,emphasisY:titleY+emphasisOffset,
      action:{label:actionLabel,x:actionX,y:actionY,w:actionWidth,h:66}
    };
  }

  function paintEditorialBanner(ctx, draft, palette, treatment) {
    ctx.save();
    const plan = editorialBannerPlan(ctx,draft,treatment);
    const write = (block,x,y,align = plan.align,color = palette.ink) => {
      if (!block.lines.length) return;
      ctx.font = block.font;
      if ("letterSpacing" in ctx) ctx.letterSpacing = block.spacing;
      ctx.textBaseline = "top";
      ctx.textAlign = align;
      ctx.fillStyle = color;
      block.lines.forEach((line,index) => ctx.fillText(line,x,y+index*block.lineHeight));
    };
    write(plan.brand,plan.anchor,58);
    write(plan.title,plan.anchor,plan.titleY);
    if (plan.emphasis) write(plan.emphasis,plan.anchor,plan.emphasisY);
    write(plan.body,plan.anchor,plan.bodyY);
    if (plan.ruled && plan.hasFooter) {
      ctx.fillStyle = palette.ink;
      ctx.fillRect(plan.left,548,plan.right-plan.left,1);
    }
    const {label,x,y,w,h} = plan.action;
    if (label.lines.length) {
      if (plan.solid) {
        ctx.fillStyle = palette.ink;
        ctx.fillRect(x,y,w,h);
      } else if (plan.outline) {
        ctx.strokeStyle = palette.ink;
        ctx.lineWidth = 2;
        ctx.strokeRect(x+1,y+1,w-2,h-2);
      }
      write(label,x+w/2,y+(h-label.lineHeight)/2,"center",plan.solid ? palette.paper : palette.ink);
      if (!plan.solid && !plan.outline) ctx.fillRect(x,y+53,w,2);
    }
    ctx.restore();
  }

  function shadeBannerLettering(ctx, palette) {
    // Inspect the actual art beneath the lettering before adding any contrast veil.
    const swatch = canvas(24), probe = swatch.getContext("2d", {willReadFrequently:true});
    probe.drawImage(ctx.canvas,90,48,810,620,0,0,24,24);
    const field = probe.getImageData(0,0,24,24).data;
    function rgb(color) {
      probe.fillStyle = color;
      probe.fillRect(0,0,1,1);
      return Array.from(probe.getImageData(0,0,1,1).data).slice(0,3);
    }
    function luminance(r,g,b) {
      const linear = n => n <= .04045 ? n / 12.92 : ((n+.055)/1.055)**2.4;
      return .2126*linear(r/255) + .7152*linear(g/255) + .0722*linear(b/255);
    }
    const ink = luminance(...rgb(palette.ink)), paper = rgb(palette.paper);
    let strength = 0;
    while (strength < .9) {
      let readable = 0;
      for (let i=0; i<field.length; i+=4) {
        const bg = luminance(field[i]*(1-strength)+paper[0]*strength,
          field[i+1]*(1-strength)+paper[1]*strength,field[i+2]*(1-strength)+paper[2]*strength);
        if ((Math.max(bg,ink)+.05)/(Math.min(bg,ink)+.05) >= 4.5) readable++;
      }
      if (readable >= field.length/4*.98) break;
      strength += .1;
    }
    if (!strength) return;
    const veil = ctx.createLinearGradient(840,0,1160,0);
    veil.addColorStop(0,palette.paper);
    veil.addColorStop(1,"rgba("+paper.join(",")+",0)");
    ctx.save();
    ctx.globalAlpha = strength;
    ctx.fillStyle = veil;
    ctx.fillRect(0,0,1160,720);
    ctx.restore();
  }

  function bannerSurface(draft, image) {
    const surface=canvas(1920);
    surface.height=720;
    const ctx=surface.getContext("2d");
    const treatment=bannerTreatment(draft,image);
    const palette=bannerPalette(draft,treatment);
    const compact=draft.design?.layout==="compacto";
    const face=compact ? "Arial, sans-serif" : "Georgia, serif";
    const split=compact ? 1060 : 1195;
    const left=84, width=split-left-72;
    ctx.fillStyle=palette.paper;
    ctx.fillRect(0,0,1920,720);
    if (treatment) {
      if (treatment === "art-led" && image) {
        paintCover(ctx,image,0,0,1920,720,1);
        shadeBannerLettering(ctx,palette);
      }
      paintEditorialBanner(ctx,draft,palette,treatment);
      return surface;
    }
    ctx.save();
    ctx.beginPath();ctx.rect(split,0,1920-split,720);ctx.clip();
    if (image) {
      paintCover(ctx,image,split,0,1920-split,720,horizontalFocus(draft.design));
    } else {
      const field=ctx.createLinearGradient(split,0,1920,720);
      field.addColorStop(0,palette.fold);field.addColorStop(1,palette.field);
      ctx.fillStyle=field;ctx.fillRect(split,0,1920-split,720);
      // Two folded planes give a type-only campaign a graphic field of its own.
      ctx.fillStyle=palette.field;ctx.beginPath();
      ctx.moveTo(split,600);ctx.bezierCurveTo(split+235,515,1800,310,1950,-125);
      ctx.lineTo(1950,740);ctx.lineTo(split,740);ctx.closePath();ctx.fill();
      ctx.save();ctx.globalAlpha=.20;ctx.fillStyle=palette.edge;ctx.beginPath();
      ctx.moveTo(split+75,735);ctx.bezierCurveTo(1510,600,1870,490,1930,240);
      ctx.lineTo(1930,735);ctx.closePath();ctx.fill();ctx.restore();
      ctx.lineWidth=1.5;ctx.strokeStyle=palette.edge;ctx.globalAlpha=.55;
      for(let i=0;i<11;i++) {
        const offset=i*12;
        ctx.beginPath();ctx.moveTo(split+110+offset,738);
        ctx.bezierCurveTo(1645+offset,605,1850+offset,535,1940,344+offset*.55);ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle=palette.ink;
    const brand=String(draft.brand?.name || "").trim();
    if (brand) textBlock(ctx,brand,{x:left,y:52,w:width,h:51},"Arial, sans-serif",28,18,palette.ink);
    ctx.fillRect(left,brand ? 115 : 61,width,2);
    const title=fitBannerText(ctx,draft.heading || draft.title,face,width,244,compact?100:112,38);
    const body=fitBannerText(ctx,draft.copy,"Arial, sans-serif",width-40,150,35,21);
    const titleY=Math.max(brand ? 145 : 113, (567-title.height-body.height-22)*.50+28);
    textBlock(ctx,title.value,{x:left,y:titleY,w:width,h:Math.max(title.size*1.18,title.height*1.045)},face,title.size,38,palette.ink,compact?"bold":"normal");
    const copyY=titleY+title.height+26;
    textBlock(ctx,body.value,{x:left,y:copyY,w:width-40,h:Math.max(body.size*1.18,body.height*1.045)},"Arial, sans-serif",body.size,21,palette.ink);
    if(draft.cta) {
      const ctaWidth=bannerButtonWidth(ctx,draft.cta,width);
      ctx.fillStyle=palette.ink;ctx.fillRect(left,586,ctaWidth,74);
      textBlock(ctx,draft.cta,{x:left+33,y:605,w:ctaWidth-60,h:42},"Arial, sans-serif",29,16,palette.paper,"bold");
    }
    return surface;
  }

  function bannerPage(draft, surface, cover) {
    const treatment = bannerTreatment(draft,cover);
    const illustrated = treatment === "art-led";
    const mobileWidth = illustrated ? 820 : 620;
    const palette = bannerPalette(draft,treatment);
    const brand = escapeHtml(draft.brand?.name);
    const heading = escapeHtml(draft.heading || draft.title);
    const copy = escapeHtml(draft.copy);
    const cta = escapeHtml(draft.cta);
    const destination = externalLink(draft.brand?.url);
    const compact = draft.design?.layout === "compacto";
    const ctx = surface.getContext("2d");
    const editorial = treatment ? editorialBannerPlan(ctx,draft,treatment) : null;
    const actionBox = editorial?.action ||
      {x:84,y:586,w:bannerButtonWidth(ctx,draft.cta,(compact ? 1060 : 1195) - 156),h:74};
    const headline = editorial?.emphasis ? escapeHtml(editorial.title.lines[0]) + " <em>" +
      escapeHtml(editorial.emphasis.lines[0]) + "</em>" : heading;
    const story = (brand ? "<header>" + brand + "</header>" : "") +
      "<h1>" + headline + "</h1>" + (copy ? "<p>" + copy + "</p>" : "");
    const action = !cta ? "" : destination
      ? '<a class="action" href="' + escapeHtml(destination) + '">' + cta + "</a>"
      : '<span class="action">' + cta + "</span>";
    const media = cover
      ? '<img class="mobile-art" src="' + embeddedJpeg(cover) + '" alt="">'
      : treatment ? "" : '<div class="mobile-art graphic" aria-hidden="true"></div>';
    const editorialMobile = !editorial ? "" : `
      @media (max-width:${mobileWidth}px) {
        main {padding:2.4rem clamp(1.45rem,6vw,2.4rem);text-align:${editorial.align}}
        .story header {margin:0 0 1.55rem;padding:0;border:0;font-size:.9rem}
        h1 {font:normal clamp(2.85rem,12vw,4.5rem)/1.04 ${bannerDisplayFace};letter-spacing:-.025em;margin:0;text-wrap:balance}
        p {margin:1.05rem 0 0;font-size:1rem;line-height:1.55}
        .action {margin:1.55rem 0 0;padding:.7rem ${editorial.solid || editorial.outline ? "1.05rem" : "0"};
          background:${editorial.solid ? palette.ink : "transparent"};color:${editorial.solid ? palette.paper : palette.ink};
          text-decoration:${editorial.solid || editorial.outline ? "none" : "underline"};text-underline-offset:.28em;
          ${editorial.outline ? `border:1px solid ${palette.ink}` : ""}}
        ${editorial.ruled && copy ? `p {border-top:1px solid ${palette.ink};padding-top:1rem}` : ""}
      }`;
    const illustratedMobile = !illustrated ? "" : `
      @media (min-width:${mobileWidth+1}px) {
        .action {min-height:44px}
      }
      @media (max-width:${mobileWidth}px) {
        main {display:flex;flex-direction:column;align-items:flex-start;padding:0}
        .mobile-art {order:-1;width:100%;height:clamp(11.5rem,60vw,21rem);max-height:none;object-position:100% 50%}
        .story {align-self:stretch;padding:clamp(1.5rem,6vw,2.8rem) clamp(1.45rem,6vw,3rem) 0}
        .story header {margin:0 0 .9rem}
        h1 {max-width:13ch;font-size:clamp(3rem,11.3vw,5.35rem);line-height:.99}
        h1 em {display:block}
        p {max-width:40ch}
        ${cta ? "" : ".story {padding-bottom:2rem}"}
        .action {display:inline-flex;align-items:center;min-height:44px;margin:1.15rem clamp(1.45rem,6vw,3rem) 2rem}
      }`;
    const css = `
      * {box-sizing:border-box}
      body {margin:0;background:${palette.paper};color:${palette.ink};font:1rem/1.5 system-ui,sans-serif}
      main {position:relative;max-width:1920px;margin:auto}
      .plate {display:block;width:100%;height:auto}
      .story {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
      .action {position:absolute;left:${actionBox.x/19.2}%;top:${actionBox.y/7.2}%;width:${actionBox.w/19.2}%;height:${actionBox.h/7.2}%;overflow:hidden;color:transparent;text-decoration:none}
      .action:focus-visible {outline:3px solid ${palette.ink};outline-offset:4px}
      .mobile-art {display:none}
      @media (max-width:${mobileWidth}px) {
        main {padding:1.55rem;overflow-wrap:anywhere}
        .plate {display:none}
        .story {position:static;width:auto;height:auto;overflow:visible;clip-path:none}
        h1 {font:${compact ? "bold" : "normal"} clamp(2.5rem,10vw,4rem)/1.04 ${compact ? "system-ui,sans-serif" : "Georgia,serif"};letter-spacing:-.035em;margin:.9rem 0}
        header {padding-bottom:.9rem;border-bottom:1px solid currentColor}
        p {white-space:pre-line}
        .action {position:static;display:inline-block;width:auto;height:auto;margin:.3rem 0 1.3rem;padding:.65rem 1.1rem;overflow:visible;background:${palette.ink};color:${palette.paper};font-weight:600}
        .mobile-art {display:block;width:100%;max-height:56vh;object-fit:cover;object-position:${horizontalFocus(draft.design)*100}% 50%}
        .graphic {height:9rem;background:linear-gradient(145deg,${palette.fold},${palette.field} 64%,${palette.edge})}
      }${editorialMobile}${illustratedMobile}`;
    const html = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + heading +
      '</title><style>' + css + '</style></head><body><main><img class="plate" alt="" src="' +
      surface.toDataURL("image/png") + '"><section class="story">' + story + '</section>' + action + media +
      '</main></body></html>';
    return new Blob([html], {type:"text/html;charset=utf-8"});
  }

  function isSinglePost(draft) {
    return draft?.kind === "instagram" && !(draft.slides?.length > 1) &&
      (draft.format === "post" || /\b(?:post|publicação)\b/i.test(draft.title || "")) &&
      !/carrossel|perfil|\bbio\b/i.test(draft.title || "");
  }

  const photoCompositions = new Set(["full-photo","photo-detail","side-photo"]);

  function isPhotoCarousel(draft) {
    return draft?.kind === "instagram" && Array.isArray(draft.slides) &&
      draft.slides.length > 0 && Array.isArray(draft.slidePhotography) &&
      draft.slidePhotography.some((photo,index) => index < draft.slides.length && photo?.referenceImageId);
  }

  function slideComposition(photo) {
    return photoCompositions.has(photo?.composition) ? photo.composition : "full-photo";
  }

  function postSurface(draft, product, image, slideBody = "") {
    const surface = canvas(1080);
    surface.height = 1350;
    const ctx = surface.getContext("2d");
    const {paper,ink} = bannerPalette(draft);
    const compact = draft.design?.layout === "compacto";
    const face = compact ? "Arial, sans-serif" : "Georgia, serif";
    const margin = 64;
    const width = surface.width - margin * 2;
    const brand = String(draft.brand?.name || "").trim();
    const title = draft.heading || draft.title;
    const name = productText(product?.name,draft);
    const price = product && draft.priceVisible !== false && Number.isFinite(product.price)
      ? currency.format(product.price) : "";
    const info = [name && name !== title ? name : "",price].filter(Boolean).join(" · ");
    const shortSlide = Boolean(slideBody) && slideBody.length <= 100 && !info && !draft.cta;
    const composition = image && draft.postComposition;
    const focus = horizontalFocus(draft.design);
    if (composition === "side-photo") {
      ctx.fillStyle = ink;
      ctx.fillRect(0,0,surface.width,surface.height);
      const imageX = 452, photoWidth = surface.width-imageX;
      // Limit the crop so a square source keeps its subject when placed in a tall column.
      const photoHeight = Math.min(1350,Math.round(photoWidth*image.naturalHeight/(image.naturalWidth*.82)));
      paintCover(ctx,image,imageX,Math.round((1350-photoHeight)/2),photoWidth,photoHeight,focus);
      const column = imageX-margin-32;
      if (brand) textBlock(ctx,brand,{x:margin,y:62,w:column,h:85},"Arial, sans-serif",26,19,paper);
      const top = slideBody ? 235 : 410;
      const titleHeight = textBlock(ctx,title,{x:margin,y:top,w:column,h:slideBody ? 315 : 509},
        "Georgia, serif",80,30,paper,"normal",true);
      if (slideBody) {
        const bodyTop = top + titleHeight + 30;
        textBlock(ctx,slideBody,{x:margin,y:bodyTop,w:column,h:(info ? 1010 : 1150)-bodyTop},"Arial, sans-serif",34,22,paper);
      }
      if (info) textBlock(ctx,info,{x:margin,y:1042,w:column,h:112},"Arial, sans-serif",28,20,paper);
      if (draft.cta) {
        ctx.fillStyle = paper;
        ctx.fillRect(margin,1180,column,1);
        textBlock(ctx,draft.cta,{x:margin,y:1206,w:column,h:88},"Arial, sans-serif",29,21,paper,"bold");
      }
      return surface;
    }
    ctx.fillStyle = paper;
    ctx.fillRect(0,0,surface.width,surface.height);
    if (brand && composition !== "full-photo") {
      textBlock(ctx,brand,{x:margin,y:43,w:width,h:48},"Arial, sans-serif",31,20,ink);
    }
    const photoTop = brand ? 108 : margin;
    if (composition === "full-photo") {
      const photoHeight = slideBody ? (shortSlide ? 908 : 798) : 956;
      paintCover(ctx,image,0,0,1080,photoHeight,focus,.28);
      if (brand) textBlock(ctx,brand,{x:margin,y:photoHeight+27,w:width,h:40},"Arial, sans-serif",26,18,ink);
      const top = photoHeight + (brand ? 84 : 39);
      const titleHeight = textBlock(ctx,title,{x:margin,y:top,w:width,h:slideBody ? 154 : 1187-top},
        "Georgia, serif",86,32,ink,"normal",true);
      if (slideBody) {
        const bodyTop = top + titleHeight + 20;
        textBlock(ctx,slideBody,{x:margin,y:bodyTop,w:width,h:(info || draft.cta ? 1178 : 1280)-bodyTop},"Arial, sans-serif",36,23,ink);
      }
    } else if (composition === "photo-detail") {
      textBlock(ctx,title,{x:margin,y:brand ? 124 : 61,w:width,h:brand ? 205 : 268},
        "Georgia, serif",91,35,ink,"normal",true);
      // A tighter, inset plate gives the product detail an independent visual hierarchy.
      const photoHeight = slideBody ? (shortSlide ? 742 : 624) : 792;
      paintCover(ctx,image,margin,354,width,photoHeight,focus);
      if (slideBody) {
        const bodyTop = 354 + photoHeight + 32;
        textBlock(ctx,slideBody,{x:margin,y:bodyTop,w:width,h:(info || draft.cta ? 1179 : 1280)-bodyTop},
          "Arial, sans-serif",36,23,ink);
      }
    } else if (image) {
      // Keep the complete subject and any lettering from a supplied photograph in view.
      const scale = Math.min(width / image.naturalWidth, (965-photoTop) / image.naturalHeight);
      const w = Math.round(image.naturalWidth * scale);
      const h = Math.round(image.naturalHeight * scale);
      const x = margin + Math.round((width-w) * focus);
      const y = photoTop + Math.round((965-photoTop-h) / 2);
      ctx.drawImage(image,x,y,w,h);
      textBlock(ctx,title,{x:margin,y:996,w:width,h:181},face,78,32,ink,compact ? "bold" : "normal",true);
    } else {
      ctx.fillStyle = ink;
      ctx.fillRect(margin,photoTop,width,2);
      textBlock(ctx,title,{x:margin,y:285,w:width,h:408},face,110,45,ink,compact ? "bold" : "normal",true);
      textBlock(ctx,productText(draft.copy,draft),{x:margin,y:744,w:width-50,h:320},"Arial, sans-serif",42,30,ink);
    }
    if (info || draft.cta) {
      ctx.fillStyle = ink;
      ctx.fillRect(margin,1204,width,2);
      const ctaWidth = info && draft.cta ? 438 : width;
      if (info) textBlock(ctx,info,{x:margin,y:1230,w:draft.cta ? width-ctaWidth-30 : width,h:75},
        "Arial, sans-serif",30,22,ink);
      if (draft.cta) textBlock(ctx,draft.cta,{x:info ? surface.width-margin-ctaWidth : margin,y:1230,w:ctaWidth,h:75},
        "Arial, sans-serif",30,22,ink,"bold");
    }
    return surface;
  }

  function slideSurface(draft, product, image, index, total, slide) {
    if (isPhotoCarousel(draft)) {
      const photo = draft.slidePhotography[index];
      const layout = {...draft,heading:slide?.title || draft.heading,copy:slide?.body || "",
        postComposition:slideComposition(photo),cta:index === total-1 ? draft.cta : ""};
      return postSurface(layout,slide?.productId ? product : null,image,slide?.body?.trim() || "");
    }
    const output = canvas(1080);
    const ctx = output.getContext("2d");
    const accent = accentOf(draft);
    const ink = "#201e1c";
    ctx.fillStyle = "#f5f2ed";
    ctx.fillRect(0, 0, 1080, 1080);
    textBlock(ctx, draft.brand?.name, {x:62,y:38,w:862,h:60}, "Arial, sans-serif", 29, 20, ink);
    if (total > 1) textBlock(ctx, (index + 1) + " / " + total, {x:929,y:42,w:95,h:48}, "Arial, sans-serif", 24, 16, "#54504a");
    ctx.fillStyle = accent;
    ctx.fillRect(62, 98, 956, 4);
    const body = slide?.body?.trim() || (!product && total === 1 ? String(draft.copy || "").trim() : "");
    const productName = productText(product?.name, draft);
    const title = slide?.title?.trim() || (index > 0 ? productName : draft.heading);
    const focus = horizontalFocus(draft.design);
    if (draft.design?.layout === "compacto") {
      if (image) paintCover(ctx, image, 62, 136, 435, 723, focus);
      const x = image ? 539 : 62;
      const width = 1018 - x;
      textBlock(ctx, title || draft.title, {x,y:body ? 162 : 290,w:width,h:body ? 325 : 486},
        "Arial, sans-serif", image ? 62 : 88, 30, ink, "bold");
      if (body) textBlock(ctx, body, {x,y:526,w:width,h:326}, "Arial, sans-serif", image ? 32 : 42, 22, "#393631");
    } else {
      if (image) paintCover(ctx, image, 62, 124, 956, body ? 454 : 578, focus);
      const top = image ? (body ? 606 : 737) : (body ? 201 : 255);
      textBlock(ctx, title || draft.title, {x:62,y:top,w:956,h:image ? 155 : 328},
        "Georgia, serif", image ? 66 : 96, 32, ink);
      if (body) {
        textBlock(ctx, body, {x:62,y:image ? 775 : 556,w:956,h:image ? 112 : 319}, "Arial, sans-serif",
          image ? 30 : 42, 22, "#393631");
      }
    }
    const label = productName && productName !== title ? productName : "";
    const amount = product && draft.priceVisible !== false && Number.isFinite(product.price) ? currency.format(product.price) : "";
    textBlock(ctx, [label, amount].filter(Boolean).join("   "), {x:62,y:902,w:956,h:74}, "Arial, sans-serif", 33,20, ink);
    ctx.fillStyle = "#bbb7b1";
    ctx.fillRect(62, 988, 956, 1);
    textBlock(ctx, draft.cta, {x:62,y:1010,w:956,h:56}, "Arial, sans-serif", 26,17, "#4a4741");
    return output;
  }

  function paintPreview(canvas, draft, product, source, index, total, slide) {
    const paint=image=>{
      const art=draft.format==="banner" ? bannerSurface(draft,image) :
        isSinglePost(draft) && !isPhotoCarousel(draft) ? postSurface(draft,product,image) : slideSurface(draft,product,image,index,total,slide);
      canvas.width=art.width;canvas.height=art.height;
      canvas.getContext("2d").drawImage(art,0,0);
    };
    paint(null);
    if(source) loadImage(source).then(image=>{if(image && canvas.isConnected) paint(image);});
  }

  async function storeFile(draft, products, pictures, cover) {
    const brand = escapeHtml(draft.brand?.name);
    const accent = accentOf(draft);
    const dest = externalLink(draft.brand?.url);
    const pickImage = (img, alt) => img ? '<img src="' + embeddedJpeg(img) + '" alt="' + escapeHtml(alt) + '">' : "";
    const rows = products.map((product, index) => {
      const price = draft.priceVisible !== false && Number.isFinite(product.price) ? '<strong>' + currency.format(product.price) + '</strong>' : '';
      const availability = Number.isInteger(product.stock) && product.stock === 0 ? '<small>Esgotado</small>' : '';
      const name = productText(product.name, draft);
      const description = productText(product.description, draft);
      return '<article>' + pickImage(pictures[index], name) + '<div><h2>' + escapeHtml(name) + '</h2><p>' +
        escapeHtml(description) + '</p>' + price + availability + '</div></article>';
    }).join("");
    const ctaText = escapeHtml(draft.cta);
    const cta = !ctaText ? '' : dest ? '<a class="cta" href="' + escapeHtml(dest) + '">' + ctaText + '</a>' : '<strong>' + ctaText + '</strong>';
    const layout = ["compacto", "editorial"].includes(draft.design?.layout) ? draft.design.layout : "";
    const focus = horizontalFocus(draft.design) * 100 + "% 50%";
    const artStyle = `
      img{object-position:${focus}}
      header,h1,h2{overflow-wrap:anywhere}
      .editorial .cover img{aspect-ratio:2.1;max-height:470px}
      .compacto .hero{display:grid;align-items:center;gap:clamp(20px,4vw,48px)}
      .compacto .hero.com-foto{grid-template-columns: minmax(0,0.95fr) minmax(0,1.05fr)}
      .compacto h1,.compacto h2{font-family:system-ui,sans-serif;letter-spacing:-.035em;font-weight:650;overflow-wrap:anywhere}
      .compacto h1{font-size:clamp(32px,4.5vw,53px);line-height:1.08}
      .compacto .cover{margin:0}
      .compacto .cover img{height:clamp(290px,40vw,430px)}
      .compacto .products{gap:14px}
      .compacto article img{aspect-ratio:3/2}
      @media(max-width:620px){.compacto .hero.com-foto{grid-template-columns:1fr}.compacto .hero{gap:14px}.compacto .cover img{height:clamp(180px,55vw,310px)}}
    `;
    const heroImage = cover ? '<figure class="cover">' + pickImage(cover, draft.heading) + '</figure>' : '';
    const heroCopy = '<div><h1>' + escapeHtml(draft.heading) + '</h1><p>' + escapeHtml(draft.copy) + '</p></div>';
    const html = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
      '<title>' + escapeHtml(draft.heading) + ' — ' + brand + '</title><style>' +
      ':root{--accent:' + accent + ';color:#201f1d;background:#f8f5ef;font:17px/1.55 system-ui,sans-serif}*{box-sizing:border-box}body{max-width:1020px;margin:auto;padding:clamp(18px,4vw,50px)}header{border-bottom:3px solid var(--accent);font-weight:650;padding-bottom:12px}main{padding-top:26px}h1,h2{font-family:Georgia,serif;line-height:1.14;font-weight:500}h1{font-size:clamp(34px,7vw,70px);margin:8px 0 18px}h2{margin:0 0 10px}p{white-space:pre-line;overflow-wrap:anywhere}img{width:100%;display:block;object-fit:cover}.cover{margin:0 0 35px}.cover img{max-height:470px}.products{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:22px;margin:30px 0}article{border:1px solid #d4d0c8;background:#fffdf8}article img{aspect-ratio:4/3}article div{padding:18px}article small{display:block}a.cta{display:inline-block;background:#272623;color:white;padding:12px 21px;text-decoration:none;border-bottom:3px solid var(--accent)}' +
      artStyle + '</style></head><body class="' + layout + '"><header>' + brand + '</header><main>' +
      '<section class="hero' + (cover ? ' com-foto' : '') + '">' + heroImage + heroCopy + '</section>' +
      '<div class="products">' + rows + '</div>' + cta + '</main></body></html>';
    return new Blob([html], {type:"text/html;charset=utf-8"});
  }

  // ZIP uses the stored method. PNG payloads have already been compressed.
  const crcTable = Uint32Array.from({length:256}, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    return value >>> 0;
  });

  function crc32(bytes) {
    let value = 0xffffffff;
    for (const byte of bytes) value = (value >>> 8) ^ crcTable[(value ^ byte) & 255];
    return (value ^ 0xffffffff) >>> 0;
  }

  function zipHeader(size) {
    const bytes = new Uint8Array(size);
    const data = new DataView(bytes.buffer);
    return {bytes, short:(offset,x) => data.setUint16(offset,x,true), long:(offset,x) => data.setUint32(offset,x,true)};
  }

  async function makeZip(files) {
    let offset = 0;
    const payload = [];
    const directory = [];
    const now = new Date();
    const dosTime = (now.getHours()<<11) | (now.getMinutes()<<5) | (now.getSeconds()>>1);
    const dosDate = ((now.getFullYear()-1980)<<9) | ((now.getMonth()+1)<<5) | now.getDate();
    for (const [path, content] of files) {
      const name = encoder.encode(path);
      const bytes = content instanceof Blob ? new Uint8Array(await content.arrayBuffer()) : encoder.encode(content);
      const crc = crc32(bytes);
      const local = zipHeader(30);
      local.long(0,0x04034b50); local.short(4,20); local.short(6,0x800); local.short(10,dosTime);
      local.short(12,dosDate); local.long(14,crc); local.long(18,bytes.length); local.long(22,bytes.length); local.short(26,name.length);
      const central = zipHeader(46);
      central.long(0,0x02014b50); central.short(4,20); central.short(6,20); central.short(8,0x800); central.short(12,dosTime);
      central.short(14,dosDate); central.long(16,crc); central.long(20,bytes.length); central.long(24,bytes.length);
      central.short(28,name.length); central.long(42,offset);
      payload.push(local.bytes, name, bytes);
      directory.push(central.bytes, name);
      offset += local.bytes.length + name.length + bytes.length;
    }
    const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
    const footer = zipHeader(22);
    footer.long(0,0x06054b50); footer.short(8,files.length); footer.short(10,files.length);
    footer.long(12,directorySize); footer.long(16,offset);
    return new Blob([...payload, ...directory, footer.bytes], {type:"application/zip"});
  }

  function startDownload(blob, name) {
    const address = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = address;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(address), 30000);
  }

  async function download(draft, {productImage, attachments, slideImages} = {}) {
    if (!draft?.approvedAt) throw new Error("Aprove esta versão antes de baixar a entrega.");
    if (!["store","instagram"].includes(draft.kind)) throw new Error("Tipo de entrega desconhecido.");
    const filename = downloadName(draft.title) + "-v" + (Number(draft.version) || 1);
    const products = Array.isArray(draft.products) ? draft.products : [];
    const profile = draft.kind === "instagram" && /perfil|bio/i.test(draft.title);
    const sources = profile ? [] : products.map(product => {
      const snapshot = product.media?.src;
      if (snapshot && snapshot !== "demo-photo") return snapshot;
      const result = typeof productImage === "function" ? productImage(product) : product.image;
      return typeof result === "string" ? result : result?.src;
    });
    const reference = draft.referenceImage;
    const attached = Array.isArray(attachments) ? attachments.find(file => file.id === reference) : null;
    const referenceSrc = attached?.src || reference?.src || (typeof reference === "string" ? reference : "");
    const [pictures, cover] = await Promise.all([
      Promise.all(sources.map(loadImage)), loadImage(referenceSrc)
    ]);
    const missing = products.filter((_,i) => sources[i] && !pictures[i]).map(p => p.name);
    if (referenceSrc && !cover) throw new Error("A imagem de capa não pôde ser aberta. Anexe a foto novamente em uma revisão.");
    if (draft.kind === "store" && draft.format === "banner") {
      if (draft.design?.bannerTreatment === "art-led" && !cover) {
        throw new Error("A arte original do banner precisa estar disponível para a exportação.");
      }
      const image=cover || pictures[0], surface=bannerSurface(draft,image);
      const treatment=bannerTreatment(draft,image);
      const version={id:draft.id,versao:draft.version,formato:"banner",largura:1920,altura:720,
        aprovadoEm:new Date(draft.approvedAt).toISOString(),titulo:draft.heading,texto:draft.copy,chamada:draft.cta,
        marca:draft.brand?.name,destino:externalLink(draft.brand?.url),layout:draft.design?.layout || "editorial",
        referencia:draft.referenceImageId || undefined,produtos:products.map(product=>product.id),
        tratamento:treatment || undefined,
        estiloDaChamada:treatment ? draft.design.bannerCta || "underline" : undefined,
        paleta:treatment ? draft.design.bannerPalette || "brand" : undefined};
      const files=[["banner.png",await pngOf(surface)],["banner.html",bannerPage(draft,surface,image)],
        ["versao.json",JSON.stringify(version,null,2)]];
      startDownload(await makeZip(files),filename+".zip");
      return {missing};
    }
    if (draft.kind === "store") {
      startDownload(await storeFile(draft, products, pictures, cover || pictures[0]), filename + ".html");
      return {missing};
    }
    const content = Array.isArray(draft.slides) ? draft.slides : [];
    const photoCarousel = isPhotoCarousel(draft);
    const slides = profile ? 0 : content.length || (/carrossel/i.test(draft.title) ? Math.max(1, products.length) : 1);
    const slideManifest = [];
    const files = [];
    for (let i = 0; i < slides; i++) {
      const slide = content[i];
      const matchedIndex = slide?.productId ? products.findIndex(product => product.id === slide.productId) : -1;
      const productIndex = matchedIndex >= 0 ? matchedIndex : i;
      const product = photoCarousel && matchedIndex < 0 ? null : products[productIndex];
      const photo = photoCarousel && draft.slidePhotography[i];
      let image = photoCarousel ? pictures[matchedIndex] : (i === 0 && cover) || pictures[productIndex];
      if (photo?.referenceImageId) {
        const id = photo.referenceImageId;
        const src = slideImages instanceof Map ? slideImages.get(id) : slideImages?.[id];
        image = typeof src === "string" ? await loadImage(src) : null;
        if (!image) throw new Error("Não foi possível abrir a foto da lâmina " + (i+1) + ". Revise a imagem antes de exportar.");
      }
      const surface = !photoCarousel && isSinglePost(draft) ? postSurface(draft,product,image) :
        slideSurface(draft, product, image, i, slides, slide);
      const png = await pngOf(surface);
      if (content.length) slideManifest.push({titulo:slide?.title, texto:slide?.body, produtoId:product?.id,
        ...(photoCarousel ? {referencia:photo?.referenceImageId,composicao:image ? slideComposition(photo) : "tipografica",
          largura:surface.width,altura:surface.height} : {})});
      files.push(["slide-" + String(i + 1).padStart(2,"0") + ".png", png]);
    }
    files.push(["legenda.txt", draft.copy || ""]);
    if (profile) {
      files.push(["avatar.png", await renderAvatar(draft, cover)], ["bio.txt", draft.copy || ""]);
    }
    if (draft.highlights?.length) {
      files.push(["destaques.txt", draft.highlights.map(item => item.title + "\n" + item.description).join("\n\n")]);
    }
    files.push(["versao.json", JSON.stringify({
      id:draft.id, versao:draft.version, destino:draft.target, aprovadoEm:new Date(draft.approvedAt).toISOString(),
      marca:draft.brand?.name, pagina:externalLink(draft.brand?.url), chamada:draft.cta, produtos:products.map(item => item.id),
      laminas:slideManifest.length ? slideManifest : undefined,
      ...(photoCarousel ? {formato:"carrossel",largura:1080,altura:1350} : isSinglePost(draft) ? {formato:"post",largura:1080,altura:1350,
        composicao:photoCompositions.has(draft.postComposition) && (cover || pictures[0]) ? draft.postComposition : undefined} : {})
    }, null, 2)]);
    startDownload(await makeZip(files), filename + ".zip");
    return {missing};
  }

  window.AgencyExport = {download, avatarStyle, paintPreview, isSinglePost, isPhotoCarousel};
})();
