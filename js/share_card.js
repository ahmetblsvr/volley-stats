/**
 * SetLine — Social Media Shareable Stat Graphic Generator (1080x1350 & 1080x1920)
 * Generates crisp, high-resolution, client-side PNG graphics for:
 *  1) Post-match player performance cards
 *  2) Season player stat cards
 *  3) Post-match & Pre-match (Matchday) match summary cards
 */

(function () {
  const state = {
    mode: null,      // 'match-player' | 'season-player' | 'match-final' | 'match-preview'
    payload: null,
    theme: 'dark',   // 'dark' | 'light'
    format: 'post',  // 'post' (1080x1350) | 'story' (1080x1920)
    lastDataUrl: '',
    lastFileName: 'setline-istatistik.png'
  };

  const FONT_HEAD = '"Outfit", "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
  const FONT_BODY = '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';

  function loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== 'string') return `rgba(37, 99, 235, ${alpha})`;
    let c = hex.trim().replace('#', '');
    if (c.length === 3) c = c.split('').map(ch => ch + ch).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(c)) return `rgba(37, 99, 235, ${alpha})`;
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1.5) {
    roundRect(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function drawFitText(ctx, text, x, y, maxW, baseSize, weight, color, align = 'left', family = FONT_HEAD) {
    let size = baseSize;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    while (size > 16) {
      ctx.font = `${weight} ${size}px ${family}`;
      if (ctx.measureText(text).width <= maxW) break;
      size -= 2;
    }
    ctx.fillText(text, x, y);
    return size;
  }

  function drawPill(ctx, text, x, y, opts = {}) {
    const {
      fontSize = 22,
      weight = 800,
      padX = 22,
      height = 46,
      bg = 'rgba(37, 99, 235, 0.16)',
      border = 'rgba(37, 99, 235, 0.4)',
      color = '#60A5FA',
      align = 'left'
    } = opts;
    ctx.font = `${weight} ${fontSize}px ${FONT_BODY}`;
    const tw = ctx.measureText(text).width;
    const w = tw + padX * 2;
    const drawX = align === 'center' ? x - w / 2 : (align === 'right' ? x - w : x);
    fillRoundRect(ctx, drawX, y, w, height, height / 2, bg, border, 1.5);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, drawX + w / 2, y + height / 2 + 1);
    return w;
  }

  function drawLogoBadge(ctx, img, cx, cy, size, fallbackCode, accentColor, isDark) {
    const r = size / 2;
    // Soft badge disc
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.96)' : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.12)';
    ctx.stroke();

    if (img) {
      const pad = size * 0.14;
      const maxDim = size - pad * 2;
      const ratio = Math.min(maxDim / img.width, maxDim / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    } else {
      ctx.fillStyle = accentColor || '#2563EB';
      ctx.font = `900 ${Math.round(size * 0.34)}px ${FONT_HEAD}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fallbackCode || 'VB', cx, cy + 2);
    }
    ctx.restore();
  }

  function getPalette(theme, accentHex) {
    const accent = accentHex && /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : '#2563EB';
    if (theme === 'light') {
      return {
        isDark: false,
        bgTop: '#F8FAFC',
        bgMid: '#FFFFFF',
        bgBot: '#F1F5F9',
        cardBg: '#FFFFFF',
        cardAlt: '#F8FAFC',
        cardBorder: 'rgba(15, 23, 42, 0.10)',
        textPrimary: '#0F172A',
        textSecondary: '#475569',
        textMuted: '#64748B',
        accent: accent === '#111111' ? '#1E293B' : accent,
        brandBlue: '#2563EB',
        gold: '#D97706',
        green: '#059669',
        rose: '#E11D48',
        barTrack: 'rgba(15, 23, 42, 0.08)',
        gridLine: 'rgba(15, 23, 42, 0.045)',
        watermark: 'rgba(15, 23, 42, 0.04)'
      };
    }
    return {
      isDark: true,
      bgTop: '#080D1A',
      bgMid: '#0E172A',
      bgBot: '#090F1E',
      cardBg: 'rgba(255, 255, 255, 0.045)',
      cardAlt: 'rgba(255, 255, 255, 0.075)',
      cardBorder: 'rgba(255, 255, 255, 0.11)',
      textPrimary: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      accent: accent === '#111111' ? '#38BDF8' : accent,
      brandBlue: '#3B82F6',
      gold: '#FBBF24',
      green: '#34D399',
      rose: '#FB7185',
      barTrack: 'rgba(255, 255, 255, 0.10)',
      gridLine: 'rgba(255, 255, 255, 0.045)',
      watermark: 'rgba(255, 255, 255, 0.035)'
    };
  }

  function drawBackground(ctx, W, H, pal, accentHex, secondaryHex) {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, pal.bgTop);
    bgGrad.addColorStop(0.5, pal.bgMid);
    bgGrad.addColorStop(1, pal.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle team glow top-right & bottom-left
    const g1 = ctx.createRadialGradient(W * 0.85, H * 0.14, 20, W * 0.85, H * 0.14, W * 0.65);
    g1.addColorStop(0, hexToRgba(accentHex || pal.brandBlue, pal.isDark ? 0.24 : 0.10));
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.12, H * 0.88, 20, W * 0.12, H * 0.88, W * 0.55);
    g2.addColorStop(0, hexToRgba(secondaryHex || pal.brandBlue, pal.isDark ? 0.18 : 0.08));
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtle geometric court lines
    ctx.save();
    ctx.strokeStyle = pal.gridLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.12, 220, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, H * 0.115);
    ctx.lineTo(W, H * 0.115);
    ctx.stroke();
    ctx.restore();

    // Top accent bar
    const topBar = ctx.createLinearGradient(0, 0, W, 0);
    topBar.addColorStop(0, accentHex || pal.brandBlue);
    topBar.addColorStop(1, secondaryHex || '#38BDF8');
    ctx.fillStyle = topBar;
    ctx.fillRect(0, 0, W, 10);
  }

  function drawBrandHeader(ctx, W, y, pal, leagueLabel, tagText) {
    // SetLine icon badge
    const ix = 64;
    const iy = y;
    fillRoundRect(ctx, ix, iy, 52, 52, 14, hexToRgba(pal.brandBlue, pal.isDark ? 0.22 : 0.12), hexToRgba(pal.brandBlue, 0.35), 1.5);
    ctx.save();
    ctx.strokeStyle = pal.brandBlue;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(ix + 26, iy + 22, 11.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(ix + 14, iy + 40);
    ctx.lineTo(ix + 38, iy + 40);
    ctx.stroke();
    ctx.restore();

    // Wordmark SetLine
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `900 38px ${FONT_HEAD}`;
    ctx.fillStyle = pal.textPrimary;
    const setW = ctx.measureText('Set').width;
    ctx.fillText('Set', ix + 68, iy + 27);
    ctx.fillStyle = pal.brandBlue;
    ctx.fillText('Line', ix + 68 + setW, iy + 27);

    // Right side pill
    drawPill(ctx, tagText, W - 64, iy + 4, {
      align: 'right',
      fontSize: 19,
      height: 44,
      padX: 20,
      bg: hexToRgba(pal.brandBlue, pal.isDark ? 0.20 : 0.10),
      border: hexToRgba(pal.brandBlue, 0.38),
      color: pal.isDark ? '#93C5FD' : '#1D4ED8'
    });

    // League sub-label
    if (leagueLabel) {
      ctx.font = `700 18px ${FONT_BODY}`;
      ctx.fillStyle = pal.textMuted;
      ctx.textAlign = 'left';
      ctx.fillText(leagueLabel.toUpperCase(), ix, iy + 78);
    }
  }

  function drawBrandFooter(ctx, W, H, pal, rightText) {
    const fy = H - (H > 1500 ? 130 : 68);
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(64, fy - 24);
    ctx.lineTo(W - 64, fy - 24);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `800 22px ${FONT_HEAD}`;
    ctx.fillStyle = pal.textPrimary;
    const sw = ctx.measureText('Set').width;
    const lw = ctx.measureText('Line').width;
    ctx.fillText('Set', 64, fy + 6);
    ctx.fillStyle = pal.brandBlue;
    ctx.fillText('Line', 64 + sw, fy + 6);

    ctx.font = `600 18px ${FONT_BODY}`;
    ctx.fillStyle = pal.textMuted;
    ctx.fillText('  •  Voleybol Analiz Portalı', 64 + sw + lw + 6, fy + 7);

    if (rightText) {
      ctx.textAlign = 'right';
      ctx.font = `700 18px ${FONT_BODY}`;
      ctx.fillStyle = pal.textMuted;
      ctx.fillText(rightText, W - 64, fy + 7);
    }
  }

  function drawHeroKpiRow(ctx, x, y, w, h, items, pal) {
    const gap = 20;
    const colW = (w - gap * (items.length - 1)) / items.length;
    items.forEach((it, i) => {
      const cx = x + i * (colW + gap);
      fillRoundRect(ctx, cx, y, colW, h, 24, it.bg || pal.cardBg, it.border || pal.cardBorder, 2);

      // Top accent line inside KPI card
      fillRoundRect(ctx, cx + 26, y, colW - 52, 5, 3, it.color || pal.brandBlue, null);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 18px ${FONT_BODY}`;
      ctx.fillStyle = pal.textMuted;
      ctx.fillText(it.label, cx + colW / 2, y + 40);

      drawFitText(ctx, String(it.value), cx + colW / 2, y + h * 0.54, colW - 32, 68, 900, it.color || pal.textPrimary, 'center', FONT_HEAD);

      if (it.sub) {
        ctx.font = `700 19px ${FONT_BODY}`;
        ctx.fillStyle = pal.textSecondary;
        ctx.fillText(it.sub, cx + colW / 2, y + h - 30);
      }
    });
  }

  function drawStatTileGrid(ctx, x, y, w, tileH, cols, tiles, pal) {
    const gap = 18;
    const colW = (w - gap * (cols - 1)) / cols;
    tiles.forEach((t, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const tx = x + col * (colW + gap);
      const ty = y + row * (tileH + gap);

      const tileBg = t.isAward
        ? hexToRgba(t.color || pal.gold, pal.isDark ? 0.14 : 0.09)
        : pal.cardBg;
      const tileBorder = t.isAward
        ? hexToRgba(t.color || pal.gold, pal.isDark ? 0.45 : 0.35)
        : pal.cardBorder;

      fillRoundRect(ctx, tx, ty, colW, tileH, 20, tileBg, tileBorder, t.isAward ? 2 : 1.5);
      if (t.isAward) {
        fillRoundRect(ctx, tx, ty + 18, 6, tileH - 36, 3, t.color || pal.gold, null);
      }

      const leftPad = t.isAward ? 28 : 24;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `800 16px ${FONT_BODY}`;
      ctx.fillStyle = t.isAward ? (t.color || pal.gold) : pal.textMuted;
      ctx.fillText(t.label, tx + leftPad, ty + 32);

      const valSize = t.isAward ? 31 : 42;
      drawFitText(ctx, String(t.value), tx + leftPad, ty + tileH * 0.54, colW - leftPad - 20, valSize, 900, t.isAward ? pal.textPrimary : (t.color || pal.textPrimary), 'left', FONT_HEAD);

      if (t.sub) {
        drawFitText(ctx, String(t.sub), tx + leftPad, ty + tileH - 25, colW - leftPad - 20, 17, 600, pal.textSecondary, 'left', FONT_BODY);
      }
    });
    const rows = Math.ceil(tiles.length / cols);
    return rows * tileH + Math.max(0, rows - 1) * gap;
  }

  function computeMatchPlayerHighlights(p, fullMatch, isHome, posFlags, pal) {
    const awards = [];
    if (!fullMatch || !fullMatch.player_stats) return awards;
    const teamList = (isHome ? fullMatch.player_stats.home : fullMatch.player_stats.away) || [];
    const allList = [...(fullMatch.player_stats.home || []), ...(fullMatch.player_stats.away || [])];
    const teamTotalPts = teamList.reduce((s, x) => s + (x.points || 0), 0);

    const isTopIn = (list, getter, minVal) => {
      const val = getter(p);
      if (val < minVal) return false;
      const maxV = Math.max(...list.map(getter));
      return val === maxV && maxV >= minVal;
    };

    const pts = p.points || 0;
    const aces = (p.serve && p.serve.aces) || 0;
    const blks = (p.block && p.block.points) || 0;
    const digs = p.digs || 0;
    const wl = p.wl || 0;
    const att = p.attack || {};
    const rec = p.reception || {};
    const setSt = p.setting || {};
    const sharePct = teamTotalPts > 0 ? Math.round((pts / teamTotalPts) * 100) : 0;

    if (!posFlags.isLibero && isTopIn(allList, x => x.points || 0, 8)) {
      awards.push({ isAward: true, label: '🏆 MAÇTA ÖNE ÇIKAN', value: 'Maçın En Skoreri', sub: `${pts} Sayı${sharePct > 0 ? ` • Takımın %${sharePct}'i` : ''}`, color: pal.gold });
    } else if (!posFlags.isLibero && isTopIn(teamList, x => x.points || 0, 6)) {
      awards.push({ isAward: true, label: '🏆 TAKIMDA ÖNE ÇIKAN', value: 'Takımın En Skoreri', sub: `${pts} Sayı${sharePct > 0 ? ` • Takımın %${sharePct}'i` : ''}`, color: pal.gold });
    }

    if (!posFlags.isLibero && isTopIn(allList, x => (x.serve && x.serve.aces) || 0, 2)) {
      awards.push({ isAward: true, label: '⚡ MAÇTA ÖNE ÇIKAN', value: 'Maçın En Çok Ace Atanı', sub: `${aces} Direkt Servis Sayısı`, color: pal.green });
    } else if (!posFlags.isLibero && isTopIn(teamList, x => (x.serve && x.serve.aces) || 0, 2)) {
      awards.push({ isAward: true, label: '⚡ TAKIMDA ÖNE ÇIKAN', value: 'Takımın En Çok Ace Atanı', sub: `${aces} Direkt Servis Sayısı`, color: pal.green });
    }

    if (!posFlags.isLibero && isTopIn(allList, x => (x.block && x.block.points) || 0, 2)) {
      awards.push({ isAward: true, label: '🧱 MAÇTA ÖNE ÇIKAN', value: 'Maçın En Çok Blok Yapanı', sub: `${blks} Blok • ${(p.block && p.block.touches) || 0} Temas`, color: pal.rose });
    } else if (!posFlags.isLibero && isTopIn(teamList, x => (x.block && x.block.points) || 0, 2)) {
      awards.push({ isAward: true, label: '🧱 TAKIMDA ÖNE ÇIKAN', value: 'Takımın En Çok Blok Yapanı', sub: `${blks} Blok • ${(p.block && p.block.touches) || 0} Temas`, color: pal.rose });
    }

    if (isTopIn(allList, x => x.digs || 0, 5)) {
      awards.push({ isAward: true, label: '🛡️ MAÇTA ÖNE ÇIKAN', value: 'Maçın En Çok Dig Yapanı', sub: `${digs} Kurtarma • %${p.dig_pct || 0} Başarı`, color: pal.brandBlue });
    } else if (isTopIn(teamList, x => x.digs || 0, 5)) {
      awards.push({ isAward: true, label: '🛡️ TAKIMDA ÖNE ÇIKAN', value: 'Takımın En Çok Dig Yapanı', sub: `${digs} Kurtarma • %${p.dig_pct || 0} Başarı`, color: pal.brandBlue });
    }

    if (!posFlags.isLibero && (att.total || 0) >= 10) {
      const qualAll = allList.filter(x => (x.attack && x.attack.total >= 10));
      const qualTeam = teamList.filter(x => (x.attack && x.attack.total >= 10));
      if (qualAll.length && isTopIn(qualAll, x => (x.attack && x.attack.kill_pct) || 0, 40)) {
        awards.push({ isAward: true, label: '⚔️ MAÇTA ÖNE ÇIKAN', value: 'Maçın En Yüksek Hücum %', sub: `%${att.kill_pct} (${att.kills}/${att.total} Kill)`, color: pal.brandBlue });
      } else if (qualTeam.length && isTopIn(qualTeam, x => (x.attack && x.attack.kill_pct) || 0, 40)) {
        awards.push({ isAward: true, label: '⚔️ TAKIMDA ÖNE ÇIKAN', value: 'Takımın Hücum % Lideri', sub: `%${att.kill_pct} (${att.kills}/${att.total} Kill)`, color: pal.brandBlue });
      }
    }

    if ((posFlags.isLibero || posFlags.isOH) && (rec.total || 0) >= 8) {
      const qualAllR = allList.filter(x => (x.reception && x.reception.total >= 8));
      const qualTeamR = teamList.filter(x => (x.reception && x.reception.total >= 8));
      if (qualAllR.length && isTopIn(qualAllR, x => (x.reception && x.reception.pos_pct) || 0, 35)) {
        awards.push({ isAward: true, label: '🎯 MAÇTA ÖNE ÇIKAN', value: 'Maçın Manşet Lideri', sub: `%${rec.pos_pct} (+) • ${rec.total} Manşet`, color: pal.green });
      } else if (qualTeamR.length && isTopIn(qualTeamR, x => (x.reception && x.reception.pos_pct) || 0, 35)) {
        awards.push({ isAward: true, label: '🎯 TAKIMDA ÖNE ÇIKAN', value: 'Takımın Manşet Lideri', sub: `%${rec.pos_pct} (+) • ${rec.total} Manşet`, color: pal.green });
      }
    }

    if (posFlags.isSetter && isTopIn(allList, x => (x.setting && x.setting.assists) || 0, 10)) {
      awards.push({ isAward: true, label: '👐 MAÇTA ÖNE ÇIKAN', value: 'Maçın Asist Lideri', sub: `${setSt.assists} Pasör Asisti • %${setSt.assist_pct || 0}`, color: pal.isDark ? '#C084FC' : '#7C3AED' });
    }

    if (!posFlags.isLibero && isTopIn(allList, x => x.wl || 0, 6)) {
      awards.push({ isAward: true, label: '📈 MAÇTA ÖNE ÇIKAN', value: 'Maçın En Yüksek W/L\'si', sub: `+${wl} Net Katkı`, color: pal.green });
    } else if (!posFlags.isLibero && isTopIn(teamList, x => x.wl || 0, 5)) {
      awards.push({ isAward: true, label: '📈 TAKIMDA ÖNE ÇIKAN', value: 'Takımın W/L Lideri', sub: `+${wl} Net Katkı`, color: pal.green });
    }

    return awards;
  }

  function computeSeasonPlayerHighlights(p, ranks, posFlags, pal) {
    const awards = [];
    const allLeague = typeof getAllLeaguePlayersStats === 'function' ? getAllLeaguePlayersStats() : [];
    const teamList = allLeague.filter(x => x.teamCode === p.teamCode);
    const isTopTeam = (getter, minVal) => {
      const val = getter(p);
      if (val < minVal || !teamList.length) return false;
      return val === Math.max(...teamList.map(getter));
    };

    const crown = (typeof activeLeague !== 'undefined' && activeLeague === 'efeler') ? 'Kralı' : 'Kraliçesi';
    if (!posFlags.isLibero && ranks && ranks.points_rank === 1) {
      awards.push({ isAward: true, label: '👑 LİG ZİRVESİ', value: `Ligin Sayı ${crown}`, sub: `${p.points} Sayı ile #1 sırada`, color: pal.gold });
    } else if (!posFlags.isLibero && isTopTeam(x => x.points || 0, 20)) {
      awards.push({ isAward: true, label: '🏆 TAKIM LİDERİ', value: 'Takımın En Skoreri', sub: `${p.points} Sayı • Ligde #${ranks ? ranks.points_rank : '-'}`, color: pal.gold });
    }

    if (!posFlags.isLibero && ranks && ranks.aces_rank === 1) {
      awards.push({ isAward: true, label: '⚡ LİG ZİRVESİ', value: `Ligin Ace ${crown}`, sub: `${p.aces} Ace ile #1 sırada`, color: pal.green });
    } else if (!posFlags.isLibero && isTopTeam(x => x.aces || 0, 5)) {
      awards.push({ isAward: true, label: '⚡ TAKIM LİDERİ', value: 'Takımın En Çok Ace Atanı', sub: `${p.aces} Ace • Ligde #${ranks ? ranks.aces_rank : '-'}`, color: pal.green });
    }

    if (!posFlags.isLibero && ranks && ranks.blocks_rank === 1) {
      awards.push({ isAward: true, label: '🧱 LİG ZİRVESİ', value: `Ligin Blok ${crown}`, sub: `${p.blocks} Blok ile #1 sırada`, color: pal.rose });
    } else if (!posFlags.isLibero && isTopTeam(x => x.blocks || 0, 8)) {
      awards.push({ isAward: true, label: '🧱 TAKIM LİDERİ', value: 'Takımın En Çok Blok Yapanı', sub: `${p.blocks} Blok • Ligde #${ranks ? ranks.blocks_rank : '-'}`, color: pal.rose });
    }

    if (isTopTeam(x => x.digs || 0, 15)) {
      awards.push({ isAward: true, label: '🛡️ TAKIM LİDERİ', value: 'Takımın En Çok Dig Yapanı', sub: `${p.digs} Dig • Ligde #${ranks ? ranks.digs_rank : '-'}`, color: pal.brandBlue });
    }

    if (posFlags.isSetter && isTopTeam(x => x.assists || 0, 30)) {
      awards.push({ isAward: true, label: '👐 TAKIM LİDERİ', value: 'Takımın Asist Lideri', sub: `${p.assists} Asist • Ligde #${ranks ? ranks.assists_rank : '-'}`, color: pal.isDark ? '#C084FC' : '#7C3AED' });
    }

    return awards;
  }

  function drawComparisonBars(ctx, x, y, w, rows, homeColor, awayColor, pal) {
    let curY = y;
    const rowH = 66;
    rows.forEach((r) => {
      const maxV = Math.max(Math.abs(r.hv), Math.abs(r.av), 0.01);
      const hPct = Math.max(0.08, Math.min(1, Math.max(r.hv, 0) / maxV));
      const aPct = Math.max(0.08, Math.min(1, Math.max(r.av, 0) / maxV));
      const hBetter = r.hv > r.av;
      const aBetter = r.av > r.hv;

      // Values & centered label
      ctx.textBaseline = 'middle';
      ctx.font = `${hBetter ? 900 : 700} 26px ${FONT_HEAD}`;
      ctx.fillStyle = hBetter ? (pal.isDark ? '#60A5FA' : '#2563EB') : pal.textSecondary;
      ctx.textAlign = 'left';
      ctx.fillText(r.hLabel, x, curY + 18);

      ctx.font = `${aBetter ? 900 : 700} 26px ${FONT_HEAD}`;
      ctx.fillStyle = aBetter ? (pal.isDark ? '#FB7185' : '#E11D48') : pal.textSecondary;
      ctx.textAlign = 'right';
      ctx.fillText(r.aLabel, x + w, curY + 18);

      ctx.font = `700 19px ${FONT_BODY}`;
      ctx.fillStyle = pal.textMuted;
      ctx.textAlign = 'center';
      ctx.fillText(r.label, x + w / 2, curY + 18);

      // Dual bars
      const barY = curY + 42;
      const barH = 12;
      const halfW = (w - 16) / 2;

      fillRoundRect(ctx, x, barY, halfW, barH, 6, pal.barTrack);
      fillRoundRect(ctx, x + halfW + 16, barY, halfW, barH, 6, pal.barTrack);

      const hw = halfW * hPct;
      const aw = halfW * aPct;
      fillRoundRect(ctx, x + halfW - hw, barY, hw, barH, 6, hBetter ? (homeColor || '#2563EB') : (pal.isDark ? '#475569' : '#94A3B8'));
      fillRoundRect(ctx, x + halfW + 16, barY, aw, barH, 6, aBetter ? (awayColor || '#E11D48') : (pal.isDark ? '#475569' : '#94A3B8'));

      curY += rowH;
    });
    return curY - y;
  }

  // =========================================================================
  // 1) POST-MATCH PLAYER PERFORMANCE CARD
  // =========================================================================
  async function drawMatchPlayerCard(ctx, W, H, pal, data) {
    const { player: p, teamMeta, oppMeta, matchMeta, sets, isHome } = data;
    const isStory = H > 1500;
    const padY = isStory ? 185 : 54;
    const teamColor = (teamMeta && teamMeta.color) || '#2563EB';
    const oppColor = (oppMeta && oppMeta.color) || '#E11D48';

    drawBackground(ctx, W, H, pal, teamColor, oppColor);

    const [teamLogo, oppLogo] = await Promise.all([
      loadImageSafe(teamMeta && teamMeta.logo),
      loadImageSafe(oppMeta && oppMeta.logo)
    ]);

    // Giant faint shirt watermark
    ctx.save();
    ctx.font = `900 390px ${FONT_HEAD}`;
    ctx.fillStyle = pal.watermark;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${p.shirt}`, W - 36, padY + 250);
    ctx.restore();

    drawBrandHeader(ctx, W, padY, pal, matchMeta.leagueUpper, 'MAÇ SONU PERFORMANSI');

    // Match context strip
    const ctxY = padY + 110;
    fillRoundRect(ctx, 64, ctxY, W - 128, 76, 18, pal.cardBg, pal.cardBorder, 1.5);
    const homeL = isHome ? teamLogo : oppLogo;
    const awayL = isHome ? oppLogo : teamLogo;
    drawLogoBadge(ctx, homeL, 114, ctxY + 38, 46, matchMeta.homeCode, teamColor, pal.isDark);
    drawLogoBadge(ctx, awayL, 384, ctxY + 38, 46, matchMeta.awayCode, oppColor, pal.isDark);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `900 28px ${FONT_HEAD}`;
    ctx.fillStyle = pal.textPrimary;
    ctx.fillText(`${matchMeta.homeCode}  ${matchMeta.setsHome} – ${matchMeta.setsAway}  ${matchMeta.awayCode}`, 249, ctxY + 39);

    ctx.textAlign = 'right';
    ctx.font = `700 20px ${FONT_BODY}`;
    ctx.fillStyle = pal.textSecondary;
    ctx.fillText(`${matchMeta.round}. Hafta  •  ${matchMeta.date}`, W - 92, ctxY + 39);

    // Player Identity Hero Block
    const heroY = ctxY + (isStory ? 130 : 104);
    drawLogoBadge(ctx, teamLogo, 128, heroY + 62, 124, matchMeta.playerTeamCode, teamColor, pal.isDark);

    // Shirt & Position pills
    let px = 216;
    px += drawPill(ctx, `#${p.shirt}`, px, heroY + 6, {
      fontSize: 22, height: 42, padX: 18,
      bg: hexToRgba(pal.accent, pal.isDark ? 0.25 : 0.14),
      border: hexToRgba(pal.accent, 0.45),
      color: pal.isDark ? '#FFFFFF' : pal.accent
    }) + 12;
    drawPill(ctx, (p.position || 'Oyuncu').toUpperCase(), px, heroY + 6, {
      fontSize: 18, height: 42, padX: 18,
      bg: pal.cardAlt, border: pal.cardBorder, color: pal.textSecondary
    });

    const displayName = getPlayerShortName(p.name);
    drawFitText(ctx, displayName, 216, heroY + 86, W - 280, 62, 900, pal.textPrimary, 'left', FONT_HEAD);

    ctx.textAlign = 'left';
    ctx.font = `700 23px ${FONT_BODY}`;
    ctx.fillStyle = pal.textSecondary;
    const setCount = p.sets_played_count || (p.sets_played && p.sets_played.length) || sets.length || 3;
    ctx.fillText(`${teamMeta.full_name || teamMeta.short_name || ''}  •  ${setCount} Set`, 216, heroY + 136);

    // Position flags (accurate position-aware stat selection)
    const posLow = (p.position || '').toLowerCase();
    const isLibero = posLow.includes('libero');
    const isOpposite = posLow.includes('çapraz');
    const isMiddle = posLow.includes('orta');
    const isSetter = posLow.includes('pasör') && !isOpposite;
    const isOH = !isLibero && !isOpposite && !isMiddle && !isSetter;
    const posFlags = { isLibero, isOpposite, isMiddle, isSetter, isOH };

    const att = p.attack || {};
    const srv = p.serve || {};
    const blk = p.block || {};
    const rec = p.reception || {};
    const setSt = p.setting || {};
    const wlVal = p.wl || 0;
    const wlStr = wlVal > 0 ? `+${wlVal}` : `${wlVal}`;

    let heroKpis;
    if (isLibero) {
      heroKpis = [
        { label: 'POZİTİF MANŞET', value: `%${rec.pos_pct || 0}`, sub: `${rec.pos || 0}/${rec.total || 0} Manşet`, color: pal.green },
        { label: 'MÜKEMMEL (++)', value: `%${rec.perf_pct || 0}`, sub: `${rec.errors || 0} Hata`, color: pal.brandBlue },
        { label: 'DEFANS (DİG)', value: `${p.digs || 0}`, sub: `%${p.dig_pct || 0} Başarı`, color: pal.gold }
      ];
    } else if (isSetter) {
      heroKpis = [
        { label: 'PASÖR ASİST', value: `${setSt.assists || 0}`, sub: `${setSt.total || 0} Pas Denemesi`, color: pal.brandBlue },
        { label: 'ASİST ORANI', value: `%${setSt.assist_pct || 0}`, sub: `%${setSt.eff_pct || 0} Etkinlik`, color: pal.green },
        { label: 'TOPLAM SAYI', value: `${p.points || 0}`, sub: `${wlStr} W/L Katkı`, color: pal.gold }
      ];
    } else {
      heroKpis = [
        { label: 'TOPLAM SAYI', value: `${p.points || 0}`, sub: `${( (p.points || 0) / Math.max(setCount, 1) ).toFixed(1)} Sayı / Set`, color: pal.gold },
        { label: 'HÜCUM BAŞARISI', value: `%${att.kill_pct || 0}`, sub: `${att.kills || 0}/${att.total || 0} Kill`, color: pal.brandBlue },
        { label: 'NET KATKI (W/L)', value: wlStr, sub: `%${att.eff_pct || 0} Hücum Etk.`, color: wlVal >= 0 ? pal.green : pal.rose }
      ];
    }

    const kpiY = heroY + (isStory ? 210 : 184);
    drawHeroKpiRow(ctx, 64, kpiY, W - 128, isStory ? 205 : 178, heroKpis, pal);

    // Position-aware 6 Tiles (NO irrelevant reception/assist for Opposites & Middles; filled with Match/Team Highlights!)
    const tilesY = kpiY + (isStory ? 245 : 206);
    const tileAttack = {
      label: 'HÜCUM (KILLS)',
      value: `${att.kills || 0} / ${att.total || 0}`,
      sub: `%${att.kill_pct || 0} Başarı • ${att.errors || 0} Hata • ${att.blocked || 0} Bloklandı`,
      color: pal.brandBlue
    };
    const tileBlock = {
      label: 'BLOK PERFORMANSI',
      value: `${blk.points || 0} Blok`,
      sub: `${blk.touches || 0} Blok Teması • ${blk.errors || 0} Hata`,
      color: pal.rose
    };
    const tileServe = {
      label: 'SERVİS & ACE',
      value: `${srv.aces || 0} Ace`,
      sub: `${srv.total || 0} Servis • ${srv.errors || 0} Servis Hatası`,
      color: pal.green
    };
    const tileDig = {
      label: 'DEFANS (DİG)',
      value: `${p.digs || 0} Dig`,
      sub: (p.dig_total || 0) > 0 ? `%${p.dig_pct || 0} Başarı (${p.digs}/${p.dig_total})` : 'Defans denemesi yok',
      color: pal.brandBlue
    };
    const tileRec = {
      label: 'MANŞET KARŞILAMA',
      value: (rec.total || 0) > 0 ? `%${rec.pos_pct || 0} (+)` : '—',
      sub: (rec.total || 0) > 0 ? `%${rec.perf_pct || 0} (++) • ${rec.total} Manşet • ${rec.errors || 0} Hata` : 'Manşet denemesi yok',
      color: pal.gold
    };
    const tileSet = {
      label: 'PASÖR ASİSTİ',
      value: `${setSt.assists || 0} Asist`,
      sub: (setSt.total || 0) > 0 ? `%${setSt.assist_pct || 0} Başarı (${setSt.total} Pas)` : 'Pas dağıtımı yok',
      color: pal.isDark ? '#C084FC' : '#7C3AED'
    };

    let tiles;
    if (isLibero) {
      tiles = [
        tileRec,
        tileDig,
        { label: 'MÜKEMMEL MANŞET (++)', value: `${rec.perf || 0} / ${rec.total || 0}`, sub: `%${rec.perf_pct || 0} Mükemmel Oranı`, color: pal.green },
        { label: 'HATA KONTROLÜ', value: `${(rec.errors || 0) + (p.dig_errors || 0)} Hata`, sub: `${rec.errors || 0} Manşet • ${p.dig_errors || 0} Defans Hatası`, color: pal.rose }
      ];
    } else if (isOpposite || isMiddle) {
      tiles = [tileAttack, tileBlock, tileServe, tileDig];
    } else if (isSetter) {
      tiles = [tileSet, tileAttack, tileBlock, tileServe, tileDig];
    } else {
      tiles = [tileAttack, tileRec, tileServe, tileBlock, tileDig];
    }

    const awards = computeMatchPlayerHighlights(p, data.fullMatch, isHome, posFlags, pal);
    const teamList = (data.fullMatch && data.fullMatch.player_stats && (isHome ? data.fullMatch.player_stats.home : data.fullMatch.player_stats.away)) || [];
    const teamPts = teamList.reduce((s, x) => s + (x.points || 0), 0);
    const sharePct = teamPts > 0 ? Math.round(((p.points || 0) / teamPts) * 100) : 0;
    const fallbacks = isLibero
      ? [
          { label: 'TOPLAM TEMAS', value: `${(rec.total || 0) + (p.dig_total || 0)}`, sub: `${rec.total || 0} Manşet + ${p.dig_total || 0} Defans`, color: pal.brandBlue },
          { label: 'SET BAŞINA DİG', value: `${((p.digs || 0) / Math.max(setCount, 1)).toFixed(1)}`, sub: `${setCount} Sette ${p.digs || 0} Dig`, color: pal.gold }
        ]
      : [
          { label: 'TAKIM SAYI PAYI', value: `%${sharePct}`, sub: `${p.points || 0} / ${teamPts} Takım Sayısı`, color: pal.gold },
          { label: 'BLOK + ACE KATKISI', value: `${(blk.points || 0) + (srv.aces || 0)} Sayı`, sub: `${blk.points || 0} Blok • ${srv.aces || 0} Ace`, color: pal.green },
          { label: 'HÜCUM ETKİNLİĞİ', value: `%${att.eff_pct || 0}`, sub: `${att.kills || 0} Kill • ${(att.errors || 0) + (att.blocked || 0)} Kayıp`, color: pal.brandBlue }
        ];

    const extras = [...awards, ...fallbacks];
    let ei = 0;
    while (tiles.length < 6 && ei < extras.length) {
      tiles.push(extras[ei++]);
    }
    const gridH = drawStatTileGrid(ctx, 64, tilesY, W - 128, isStory ? 156 : 126, 2, tiles, pal);

    // Set Scores Strip at bottom
    if (sets && sets.length > 0) {
      const setsY = tilesY + gridH + (isStory ? 44 : 28);
      const gap = 14;
      const pillW = (W - 128 - gap * (sets.length - 1)) / sets.length;
      sets.forEach((s, idx) => {
        const sx = 64 + idx * (pillW + gap);
        fillRoundRect(ctx, sx, setsY, pillW, 74, 16, pal.cardBg, pal.cardBorder, 1.5);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 15px ${FONT_BODY}`;
        ctx.fillStyle = pal.textMuted;
        ctx.fillText(`${s.set_number}. SET`, sx + pillW / 2, setsY + 23);
        ctx.font = `900 24px ${FONT_HEAD}`;
        ctx.fillStyle = pal.textPrimary;
        ctx.fillText(`${s.score.home} – ${s.score.away}`, sx + pillW / 2, setsY + 51);
      });
    }

    drawBrandFooter(ctx, W, H, pal, `${matchMeta.leagueShort} • 2026-27`);
  }

  // =========================================================================
  // 2) SEASON PLAYER STAT CARD
  // =========================================================================
  async function drawSeasonPlayerCard(ctx, W, H, pal, data) {
    const { player: p, teamMeta, ranks, leagueCfg } = data;
    const isStory = H > 1500;
    const padY = isStory ? 185 : 54;
    const teamColor = (teamMeta && teamMeta.color) || '#2563EB';

    drawBackground(ctx, W, H, pal, teamColor, '#38BDF8');
    const teamLogo = await loadImageSafe(teamMeta && teamMeta.logo);

    ctx.save();
    ctx.font = `900 400px ${FONT_HEAD}`;
    ctx.fillStyle = pal.watermark;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${p.shirt}`, W - 36, padY + 240);
    ctx.restore();

    drawBrandHeader(ctx, W, padY, pal, leagueCfg.upperName, '2026-27 SEZON KARNESİ');

    // Player Identity
    const heroY = padY + (isStory ? 150 : 120);
    drawLogoBadge(ctx, teamLogo, 132, heroY + 66, 132, p.teamCode, teamColor, pal.isDark);

    let px = 222;
    px += drawPill(ctx, `#${p.shirt}`, px, heroY + 6, {
      fontSize: 22, height: 42, padX: 18,
      bg: hexToRgba(pal.accent, pal.isDark ? 0.25 : 0.14),
      border: hexToRgba(pal.accent, 0.45),
      color: pal.isDark ? '#FFFFFF' : pal.accent
    }) + 12;
    drawPill(ctx, (p.position || 'Oyuncu').toUpperCase(), px, heroY + 6, {
      fontSize: 18, height: 42, padX: 18,
      bg: pal.cardAlt, border: pal.cardBorder, color: pal.textSecondary
    });

    drawFitText(ctx, getPlayerShortName(p.name), 222, heroY + 88, W - 286, 64, 900, pal.textPrimary, 'left', FONT_HEAD);

    ctx.textAlign = 'left';
    ctx.font = `700 23px ${FONT_BODY}`;
    ctx.fillStyle = pal.textSecondary;
    ctx.fillText(`${teamMeta.full_name || teamMeta.short_name || p.teamCode}  •  ${p.matches_played} Maç • ${p.sets_played} Set`, 222, heroY + 138);

    // League Rank Badges Row
    const rankY = heroY + (isStory ? 200 : 182);
    const rankPills = [];
    if (ranks) {
      if (ranks.points_rank) rankPills.push({ txt: `🔥 #${ranks.points_rank} SAYI`, col: pal.gold });
      if (ranks.blocks_rank) rankPills.push({ txt: `🧱 #${ranks.blocks_rank} BLOK`, col: pal.rose });
      if (ranks.aces_rank) rankPills.push({ txt: `⚡ #${ranks.aces_rank} ACE`, col: pal.green });
      if (ranks.assists_rank && (p.assists || 0) >= 20) rankPills.push({ txt: `👐 #${ranks.assists_rank} ASİST`, col: pal.brandBlue });
      else if (ranks.digs_rank) rankPills.push({ txt: `🛡️ #${ranks.digs_rank} DİG`, col: pal.brandBlue });
    }
    if (rankPills.length) {
      let rx = 64;
      rankPills.forEach(rp => {
        rx += drawPill(ctx, rp.txt, rx, rankY, {
          fontSize: 19, height: 44, padX: 18,
          bg: hexToRgba(rp.col, pal.isDark ? 0.16 : 0.10),
          border: hexToRgba(rp.col, 0.36),
          color: rp.col
        }) + 12;
      });
    }

    const posLow = (p.position || '').toLowerCase();
    const isLibero = posLow.includes('libero');
    const isOpposite = posLow.includes('çapraz');
    const isMiddle = posLow.includes('orta');
    const isSetter = posLow.includes('pasör') && !isOpposite;
    const isOH = !isLibero && !isOpposite && !isMiddle && !isSetter;
    const posFlags = { isLibero, isOpposite, isMiddle, isSetter, isOH };
    const setsN = Math.max(p.sets_played || 1, 1);
    const killPct = p.attacks > 0 ? ((p.kills / p.attacks) * 100).toFixed(1) : '0.0';
    const effPct = p.attacks > 0 ? (((p.kills - (p.attack_errors || 0) - (p.attack_blocked || 0)) / p.attacks) * 100).toFixed(1) : '0.0';
    const recPosPct = p.rec_total > 0 ? ((p.rec_pos / p.rec_total) * 100).toFixed(1) : '0.0';
    const recPerfPct = p.rec_total > 0 ? ((p.rec_perf / p.rec_total) * 100).toFixed(1) : '0.0';
    const digPct = p.dig_total > 0 ? ((p.digs / p.dig_total) * 100).toFixed(1) : '0.0';
    const assistPct = p.set_total > 0 ? ((p.assists / p.set_total) * 100).toFixed(1) : '0.0';
    const wlStr = (p.wl || 0) > 0 ? `+${p.wl}` : `${p.wl || 0}`;

    let heroKpis;
    if (isLibero) {
      heroKpis = [
        { label: 'POZİTİF MANŞET', value: `%${recPosPct}`, sub: `${p.rec_total || 0} Manşet`, color: pal.green },
        { label: 'MÜKEMMEL (++)', value: `%${recPerfPct}`, sub: `${p.rec_errors || 0} Hata`, color: pal.brandBlue },
        { label: 'TOPLAM DİG', value: `${p.digs || 0}`, sub: `%${digPct} Başarı`, color: pal.gold }
      ];
    } else if (isSetter) {
      heroKpis = [
        { label: 'PASÖR ASİST', value: `${p.assists || 0}`, sub: `${((p.assists || 0) / setsN).toFixed(2)} Asist / Set`, color: pal.brandBlue },
        { label: 'ASİST ORANI', value: `%${assistPct}`, sub: `${p.set_total || 0} Pas`, color: pal.green },
        { label: 'TOPLAM SAYI', value: `${p.points || 0}`, sub: `${wlStr} W/L`, color: pal.gold }
      ];
    } else {
      heroKpis = [
        { label: 'TOPLAM SAYI', value: `${p.points || 0}`, sub: `${((p.points || 0) / setsN).toFixed(2)} Sayı / Set`, color: pal.gold },
        { label: 'HÜCUM BAŞARISI', value: `%${killPct}`, sub: `${p.kills || 0}/${p.attacks || 0} Kill`, color: pal.brandBlue },
        { label: 'NET KATKI (W/L)', value: wlStr, sub: `%${effPct} Etkinlik`, color: (p.wl || 0) >= 0 ? pal.green : pal.rose }
      ];
    }

    const kpiY = rankY + (isStory ? 92 : 76);
    drawHeroKpiRow(ctx, 64, kpiY, W - 128, isStory ? 210 : 184, heroKpis, pal);

    const tilesY = kpiY + (isStory ? 250 : 216);
    const sTileAtt = { label: 'HÜCUM (KILLS)', value: `${p.kills || 0}`, sub: `${p.attacks || 0} Deneme • %${killPct} Kill • %${effPct} Etk.`, color: pal.brandBlue };
    const sTileBlk = { label: 'KAZANILAN BLOK', value: `${p.blocks || 0}`, sub: `${((p.blocks || 0) / setsN).toFixed(2)} Blok / Set`, color: pal.rose };
    const sTileAce = { label: 'SERVİS ACE', value: `${p.aces || 0}`, sub: `${((p.aces || 0) / setsN).toFixed(2)} Ace / Set${(p.serve_total || 0) > 0 ? ` • ${p.serve_total} Servis` : ''}`, color: pal.green };
    const sTileRec = { label: 'MANŞET', value: (p.rec_total || 0) > 0 ? `%${recPosPct}` : '—', sub: (p.rec_total || 0) > 0 ? `%${recPerfPct} Mükemmel • ${p.rec_total} Toplam` : 'Manşet verisi yok', color: pal.gold };
    const sTileDig = { label: 'SAVUNMA (DİG)', value: `${p.digs || 0}`, sub: `%${digPct} Başarı • ${((p.digs || 0) / setsN).toFixed(2)} Dig / Set`, color: pal.brandBlue };
    const sTileSet = { label: 'PASÖR ASİSTİ', value: `${p.assists || 0}`, sub: (p.set_total || 0) > 0 ? `%${assistPct} Başarı (${p.set_total} Pas)` : 'Pas dağıtımı yok', color: pal.isDark ? '#C084FC' : '#7C3AED' };

    let tiles;
    if (isLibero) {
      tiles = [
        sTileRec,
        sTileDig,
        { label: 'MÜKEMMEL MANŞET (++)', value: `%${recPerfPct}`, sub: `${p.rec_perf || 0} / ${p.rec_total || 0} Manşet`, color: pal.green },
        { label: 'SET BAŞINA DİG', value: `${((p.digs || 0) / setsN).toFixed(2)}`, sub: `${p.sets_played || 0} Sette ${p.digs || 0} Dig`, color: pal.gold }
      ];
    } else if (isOpposite || isMiddle) {
      tiles = [sTileAtt, sTileBlk, sTileAce, sTileDig];
    } else if (isSetter) {
      tiles = [sTileSet, sTileAtt, sTileBlk, sTileAce, sTileDig];
    } else {
      tiles = [sTileAtt, sTileRec, sTileAce, sTileBlk, sTileDig];
    }

    const sAwards = computeSeasonPlayerHighlights(p, ranks, posFlags, pal);
    const sFallbacks = [
      { label: 'MAÇ BAŞINA SAYI', value: `${((p.points || 0) / Math.max(p.matches_played || 1, 1)).toFixed(1)}`, sub: `${p.matches_played || 0} Maçta ${p.points || 0} Sayı`, color: pal.gold },
      { label: 'BLOK + ACE KATKISI', value: `${(p.blocks || 0) + (p.aces || 0)} Sayı`, sub: `${p.blocks || 0} Blok • ${p.aces || 0} Ace`, color: pal.green },
      { label: 'HÜCUM ETKİNLİĞİ', value: `%${effPct}`, sub: `${p.kills || 0} Kill • ${p.attacks || 0} Deneme`, color: pal.brandBlue }
    ];
    const sExtras = [...sAwards, ...sFallbacks];
    let si = 0;
    while (tiles.length < 6 && si < sExtras.length) {
      tiles.push(sExtras[si++]);
    }
    drawStatTileGrid(ctx, 64, tilesY, W - 128, isStory ? 165 : 138, 2, tiles, pal);

    drawBrandFooter(ctx, W, H, pal, `${leagueCfg.shortName} • 2026-27`);
  }

  // =========================================================================
  // 3) POST-MATCH & PRE-MATCH SUMMARY CARD
  // =========================================================================
  async function drawMatchCard(ctx, W, H, pal, data) {
    const { isPlayed, homeMeta, awayMeta, matchEntry, statsData, leagueCfg } = data;
    const isStory = H > 1500;
    const padY = isStory ? 185 : 54;
    const hCol = (homeMeta && homeMeta.color) || '#2563EB';
    const aCol = (awayMeta && awayMeta.color) || '#E11D48';

    drawBackground(ctx, W, H, pal, hCol, aCol);

    const [hLogo, aLogo] = await Promise.all([
      loadImageSafe(homeMeta && homeMeta.logo),
      loadImageSafe(awayMeta && awayMeta.logo)
    ]);

    const badgeTag = isPlayed ? 'MAÇ SONUCU' : 'MAÇ ÖNÜ • MATCHDAY';
    drawBrandHeader(ctx, W, padY, pal, `${leagueCfg.upperName}  •  ${matchEntry.round || (statsData && statsData.round) || '1'}. HAFTA`, badgeTag);

    // Big Scoreboard Box
    const sbY = padY + (isStory ? 140 : 114);
    const sbH = isPlayed ? (isStory ? 330 : 290) : (isStory ? 340 : 300);
    fillRoundRect(ctx, 64, sbY, W - 128, sbH, 28, pal.cardBg, pal.cardBorder, 2);

    const leftX = 235;
    const rightX = W - 235;
    const logoY = sbY + 112;

    drawLogoBadge(ctx, hLogo, leftX, logoY, 138, homeMeta.code, hCol, pal.isDark);
    drawLogoBadge(ctx, aLogo, rightX, logoY, 138, awayMeta.code, aCol, pal.isDark);

    drawFitText(ctx, homeMeta.short_name || homeMeta.name, leftX, logoY + 106, 300, 32, 900, pal.textPrimary, 'center', FONT_HEAD);
    drawFitText(ctx, awayMeta.short_name || awayMeta.name, rightX, logoY + 106, 300, 32, 900, pal.textPrimary, 'center', FONT_HEAD);

    if (isPlayed && statsData) {
      // Score center
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 104px ${FONT_HEAD}`;
      ctx.fillStyle = pal.textPrimary;
      ctx.fillText(`${statsData.result.sets_home} – ${statsData.result.sets_away}`, W / 2, logoY + 6);

      // Set score pills inside bottom of scoreboard box
      const sets = statsData.sets || [];
      if (sets.length) {
        const setStr = sets.map(s => `${s.score.home}-${s.score.away}`).join('   •   ');
        ctx.font = `800 22px ${FONT_HEAD}`;
        ctx.fillStyle = pal.textSecondary;
        ctx.fillText(setStr, W / 2, sbY + sbH - 36);
      }

      // Top Scorers Strip
      const mvpY = sbY + sbH + (isStory ? 44 : 26);
      const homeTop = [...(statsData.player_stats.home || [])].sort((a, b) => (b.points || 0) - (a.points || 0))[0];
      const awayTop = [...(statsData.player_stats.away || [])].sort((a, b) => (b.points || 0) - (a.points || 0))[0];
      const halfW = (W - 128 - 20) / 2;

      [
        { p: homeTop, x: 64, lbl: `${homeMeta.code} EN SKORER`, col: pal.brandBlue },
        { p: awayTop, x: 64 + halfW + 20, lbl: `${awayMeta.code} EN SKORER`, col: pal.rose }
      ].forEach(item => {
        fillRoundRect(ctx, item.x, mvpY, halfW, 134, 22, pal.cardBg, pal.cardBorder, 1.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `800 16px ${FONT_BODY}`;
        ctx.fillStyle = item.col;
        ctx.fillText(item.lbl, item.x + 24, mvpY + 30);
        if (item.p) {
          drawFitText(ctx, `#${item.p.shirt} ${getPlayerShortName(item.p.name)}`, item.x + 24, mvpY + 72, halfW - 140, 28, 900, pal.textPrimary, 'left', FONT_HEAD);
          ctx.font = `700 17px ${FONT_BODY}`;
          ctx.fillStyle = pal.textMuted;
          ctx.fillText(`%${(item.p.attack && item.p.attack.kill_pct) || 0} Hücum • ${(item.p.block && item.p.block.points) || 0} Blok • ${(item.p.serve && item.p.serve.aces) || 0} Ace`, item.x + 24, mvpY + 106);

          ctx.textAlign = 'right';
          ctx.font = `900 48px ${FONT_HEAD}`;
          ctx.fillStyle = pal.gold;
          ctx.fillText(`${item.p.points || 0}`, item.x + halfW - 24, mvpY + 66);
          ctx.font = `800 14px ${FONT_BODY}`;
          ctx.fillStyle = pal.textMuted;
          ctx.fillText('SAYI', item.x + halfW - 24, mvpY + 102);
        }
      });

      // Team Comparison Bars
      const tsH = statsData.team_stats.home || {};
      const tsA = statsData.team_stats.away || {};
      const compY = mvpY + 134 + (isStory ? 44 : 26);
      const compRows = [
        { label: 'HÜCUM BAŞARISI', hv: (tsH.attack && tsH.attack.kill_pct) || 0, av: (tsA.attack && tsA.attack.kill_pct) || 0, hLabel: `%${(tsH.attack && tsH.attack.kill_pct) || 0}`, aLabel: `%${(tsA.attack && tsA.attack.kill_pct) || 0}` },
        { label: 'BLOK SAYISI', hv: (tsH.block && tsH.block.points) || 0, av: (tsA.block && tsA.block.points) || 0, hLabel: `${(tsH.block && tsH.block.points) || 0}`, aLabel: `${(tsA.block && tsA.block.points) || 0}` },
        { label: 'SERVİS ACE', hv: (tsH.serve && tsH.serve.aces) || 0, av: (tsA.serve && tsA.serve.aces) || 0, hLabel: `${(tsH.serve && tsH.serve.aces) || 0}`, aLabel: `${(tsA.serve && tsA.serve.aces) || 0}` },
        { label: 'POZİTİF MANŞET', hv: (tsH.reception && tsH.reception.pos_pct) || 0, av: (tsA.reception && tsA.reception.pos_pct) || 0, hLabel: `%${(tsH.reception && tsH.reception.pos_pct) || 0}`, aLabel: `%${(tsA.reception && tsA.reception.pos_pct) || 0}` },
        { label: 'DEFANS (DİG)', hv: tsH.dig_pct || 0, av: tsA.dig_pct || 0, hLabel: `%${tsH.dig_pct || 0}`, aLabel: `%${tsA.dig_pct || 0}` },
        { label: 'RAKİP HATASINDAN SAYI', hv: tsH.opp_errors || 0, av: tsA.opp_errors || 0, hLabel: `${tsH.opp_errors || 0}`, aLabel: `${tsA.opp_errors || 0}` }
      ];
      const boxH = compRows.length * 66 + 64;
      fillRoundRect(ctx, 64, compY, W - 128, boxH, 24, pal.cardBg, pal.cardBorder, 1.5);
      ctx.textAlign = 'center';
      ctx.font = `800 18px ${FONT_BODY}`;
      ctx.fillStyle = pal.textMuted;
      ctx.fillText('TAKIM İSTATİSTİKLERİ KARŞILAŞTIRMASI', W / 2, compY + 34);
      drawComparisonBars(ctx, 100, compY + 56, W - 200, compRows, '#2563EB', '#E11D48', pal);

    } else {
      // PRE-MATCH / MATCHDAY LAYOUT
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 58px ${FONT_HEAD}`;
      ctx.fillStyle = pal.brandBlue;
      ctx.fillText('VS', W / 2, logoY - 4);

      const standingsMap = typeof computeQuickStandingsMap === 'function' ? computeQuickStandingsMap() : new Map();
      const hSt = standingsMap.get(homeMeta.code) || { rank: '-', wins: 0, losses: 0, points: 0, form: [] };
      const aSt = standingsMap.get(awayMeta.code) || { rank: '-', wins: 0, losses: 0, points: 0, form: [] };

      ctx.font = `700 20px ${FONT_BODY}`;
      ctx.fillStyle = pal.textSecondary;
      ctx.fillText(`#${hSt.rank} • ${hSt.wins}G-${hSt.losses}M • ${hSt.points}P`, leftX, logoY + 144);
      ctx.fillText(`#${aSt.rank} • ${aSt.wins}G-${aSt.losses}M • ${aSt.points}P`, rightX, logoY + 144);

      // Date / Time / Venue Banner
      const infoY = sbY + sbH + (isStory ? 38 : 24);
      fillRoundRect(ctx, 64, infoY, W - 128, 108, 22, pal.cardBg, pal.cardBorder, 1.5);
      const venue = typeof resolveMatchVenue === 'function' ? resolveMatchVenue(matchEntry, null) : { hall: matchEntry.hall || '', city: matchEntry.city || '' };
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 28px ${FONT_HEAD}`;
      ctx.fillStyle = pal.textPrimary;
      ctx.fillText(`📅 ${matchEntry.date || 'Yakında'}   •   ⏰ ${matchEntry.time || '14:00'}`, W / 2, infoY + 36);
      ctx.font = `700 20px ${FONT_BODY}`;
      ctx.fillStyle = pal.textSecondary;
      drawFitText(ctx, `📍 ${venue.hall}, ${venue.city}   •   📺 ${matchEntry.tv_channel || 'TVF Voleybol TV'}`, W / 2, infoY + 76, W - 176, 20, 700, pal.textSecondary, 'center', FONT_BODY);

      // Season Averages Comparison
      const mMap = typeof getAggregatedTeamsMetricsMap === 'function' ? getAggregatedTeamsMetricsMap() : new Map();
      const hMet = mMap.get(homeMeta.code);
      const aMet = mMap.get(awayMeta.code);
      if (hMet && aMet) {
        const compY = infoY + 108 + (isStory ? 44 : 26);
        const compRows = [
          { label: 'HÜCUM BAŞARISI', hv: hMet.kill_pct, av: aMet.kill_pct, hLabel: `%${hMet.kill_pct}`, aLabel: `%${aMet.kill_pct}` },
          { label: 'HÜCUM ETKİNLİĞİ', hv: hMet.eff_pct, av: aMet.eff_pct, hLabel: `%${hMet.eff_pct}`, aLabel: `%${aMet.eff_pct}` },
          { label: 'BLOK / SET', hv: hMet.blocks_per_set, av: aMet.blocks_per_set, hLabel: hMet.blocks_per_set.toFixed(2), aLabel: aMet.blocks_per_set.toFixed(2) },
          { label: 'ACE / SET', hv: hMet.aces_per_set, av: aMet.aces_per_set, hLabel: hMet.aces_per_set.toFixed(2), aLabel: aMet.aces_per_set.toFixed(2) },
          { label: 'POZİTİF MANŞET', hv: hMet.rec_pos_pct, av: aMet.rec_pos_pct, hLabel: `%${hMet.rec_pos_pct}`, aLabel: `%${aMet.rec_pos_pct}` },
          { label: 'DEFANS (DİG)', hv: hMet.dig_pct, av: aMet.dig_pct, hLabel: `%${hMet.dig_pct}`, aLabel: `%${aMet.dig_pct}` }
        ];
        const boxH = compRows.length * 66 + 68;
        fillRoundRect(ctx, 64, compY, W - 128, boxH, 24, pal.cardBg, pal.cardBorder, 1.5);
        ctx.textAlign = 'center';
        ctx.font = `800 18px ${FONT_BODY}`;
        ctx.fillStyle = pal.textMuted;
        ctx.fillText('SEZON ORTALAMALARI KARŞILAŞTIRMASI', W / 2, compY + 34);
        drawComparisonBars(ctx, 100, compY + 58, W - 200, compRows, '#2563EB', '#E11D48', pal);
      }
    }

    const venueF = typeof resolveMatchVenue === 'function' ? resolveMatchVenue(matchEntry, statsData) : { hall: '', city: '' };
    drawBrandFooter(ctx, W, H, pal, `${matchEntry.date || ''} • ${venueF.city || ''}`);
  }

  // =========================================================================
  // MODAL RENDERING & EXPORT CONTROLS
  // =========================================================================
  async function renderCurrentShareGraphic() {
    const canvas = document.getElementById('shareCardCanvas');
    const previewImg = document.getElementById('shareCardPreviewImg');
    if (!canvas || !state.payload) return;

    const W = 1080;
    const H = state.format === 'story' ? 1920 : 1350;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }

    const accentHex = (state.payload.teamMeta && state.payload.teamMeta.color)
      || (state.payload.homeMeta && state.payload.homeMeta.color)
      || '#2563EB';
    const pal = getPalette(state.theme, accentHex);

    if (state.mode === 'match-player') {
      await drawMatchPlayerCard(ctx, W, H, pal, state.payload);
    } else if (state.mode === 'season-player') {
      await drawSeasonPlayerCard(ctx, W, H, pal, state.payload);
    } else {
      await drawMatchCard(ctx, W, H, pal, state.payload);
    }

    try {
      state.lastDataUrl = canvas.toDataURL('image/png');
      if (previewImg) {
        previewImg.src = state.lastDataUrl;
        previewImg.style.aspectRatio = state.format === 'story' ? '9 / 16' : '4 / 5';
      }
    } catch (e) {
      console.warn('Share canvas export warning:', e);
    }

    // Update active toggle states
    document.querySelectorAll('#shareCardThemeGroup .share-opt-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-share-theme') === state.theme);
    });
    document.querySelectorAll('#shareCardFormatGroup .share-opt-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-share-format') === state.format);
    });
  }

  function slugifyFile(s) {
    return String(s || 'setline')
      .toLowerCase()
      .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
      .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'setline';
  }

  function openShareModalWith(mode, payload, fileSlug) {
    state.mode = mode;
    state.payload = payload;
    state.lastFileName = `setline-${slugifyFile(fileSlug)}.png`;

    const modal = document.getElementById('shareCardModal');
    if (!modal) return;
    if (typeof openModal === 'function') openModal(modal);
    else modal.classList.add('open');

    const titleEl = document.getElementById('shareCardModalTitle');
    if (titleEl) {
      const titles = {
        'match-player': '📸 Maç Sonu Oyuncu Kartı',
        'season-player': '📸 Sezon Oyuncu İstatistik Kartı',
        'match-final': '📸 Maç Sonucu Paylaşım Kartı',
        'match-preview': '📸 Maç Önü Paylaşım Kartı'
      };
      titleEl.textContent = titles[mode] || '📸 Paylaşım Görseli';
    }

    renderCurrentShareGraphic();
  }

  // Public Triggers
  window.openMatchPlayerShareCard = function () {
    const p = window._lastModalPlayer;
    if (!p || !matchData) return;
    const isHome = p.team_key === 'home';
    const teamRaw = isHome ? matchData.home_team : matchData.away_team;
    const oppRaw = isHome ? matchData.away_team : matchData.home_team;
    const teamMeta = getTeamMeta(teamRaw);
    const oppMeta = getTeamMeta(oppRaw);
    const matchEntry = (matchesIndex || []).find(m => m.match_id === currentMatchId) || {};
    const cfg = getLeagueCfg();

    // Close player modal underneath so share modal sits cleanly
    const pm = document.getElementById('playerModal');
    if (pm && pm.classList.contains('open') && typeof closeModal === 'function') {
      closeModal(pm, false);
    }

    openShareModalWith('match-player', {
      player: p,
      teamMeta,
      oppMeta,
      isHome,
      fullMatch: matchData,
      sets: matchData.sets || [],
      matchMeta: {
        leagueUpper: cfg.upperName,
        leagueShort: cfg.shortName,
        round: matchEntry.round || matchData.round || '1',
        date: matchEntry.date || matchData.date || '',
        homeCode: getTeamCode(matchData.home_team),
        awayCode: getTeamCode(matchData.away_team),
        setsHome: matchData.result ? matchData.result.sets_home : 0,
        setsAway: matchData.result ? matchData.result.sets_away : 0,
        playerTeamCode: teamMeta.code || ''
      }
    }, `${getPlayerShortName(p.name)}-${currentMatchId}`);
  };

  window.openSeasonPlayerShareCard = function () {
    const ctx = window._lastProfilePlayer;
    if (!ctx || !ctx.player) return;
    openShareModalWith('season-player', {
      player: ctx.player,
      teamMeta: getTeamMeta(ctx.player.teamCode),
      ranks: ctx.ranks || null,
      leagueCfg: getLeagueCfg()
    }, `${getPlayerShortName(ctx.player.name)}-sezon`);
  };

  window.openCurrentMatchShareCard = function () {
    const matchEntry = (matchesIndex || []).find(m => m.match_id === currentMatchId) || {};
    const isPlayed = !!(matchData && matchData.player_stats && matchData.result);
    const homeRaw = (isPlayed ? matchData.home_team : matchEntry.home_team) || {};
    const awayRaw = (isPlayed ? matchData.away_team : matchEntry.away_team) || {};
    const homeMeta = getTeamMeta(homeRaw);
    const awayMeta = getTeamMeta(awayRaw);

    openShareModalWith(isPlayed ? 'match-final' : 'match-preview', {
      isPlayed,
      homeMeta,
      awayMeta,
      matchEntry,
      statsData: isPlayed ? matchData : null,
      leagueCfg: getLeagueCfg()
    }, `${homeMeta.code || 'ev'}-${awayMeta.code || 'dep'}-${currentMatchId || 'mac'}`);
  };

  window.setShareCardTheme = function (theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    renderCurrentShareGraphic();
  };

  window.setShareCardFormat = function (fmt) {
    state.format = fmt === 'story' ? 'story' : 'post';
    renderCurrentShareGraphic();
  };

  window.downloadShareCardPng = function () {
    if (!state.lastDataUrl) return;
    const a = document.createElement('a');
    a.href = state.lastDataUrl;
    a.download = state.lastFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  window.nativeShareCardPng = async function () {
    const canvas = document.getElementById('shareCardCanvas');
    const btn = document.getElementById('btnShareCardNative');
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], state.lastFileName, { type: 'image/png' });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'SetLine Voleybol İstatistik Kartı'
          });
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
      // Desktop fallback: copy PNG directly to clipboard
      try {
        if (navigator.clipboard && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          if (btn) {
            const orig = btn.innerHTML;
            btn.innerHTML = '✓ Panoya Kopyalandı!';
            setTimeout(() => { btn.innerHTML = orig; }, 2000);
          }
          return;
        }
      } catch (_) {}
      // Final fallback: direct download
      window.downloadShareCardPng();
    }, 'image/png');
  };
})();
