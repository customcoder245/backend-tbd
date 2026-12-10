import ExcelJS from "exceljs";
import {
  DEFAULT_TECHNICAL_AUDIT_ROWS,
  DEFAULT_SURVEY_QUESTIONS,
  computeRagSummary
} from "./benefitsRagHelper.js";

const applyBorder = (cell, color = "CBD5E1") => {
  cell.border = {
    top: { style: "thin", color: { argb: color } },
    left: { style: "thin", color: { argb: color } },
    bottom: { style: "thin", color: { argb: color } },
    right: { style: "thin", color: { argb: color } }
  };
};

const styleRagCell = (cell, rag) => {
  const s = (rag || "").trim();
  let bg = "F1F5F9";
  let fg = "475569";
  if (s === "Green") {
    bg = "D4EDDA";
    fg = "1E824C";
  } else if (s === "Amber") {
    bg = "FFF1CC";
    fg = "B45309";
  } else if (s === "Red") {
    bg = "F8D7D3";
    fg = "C0392B";
  }
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
  cell.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: fg } };
  cell.alignment = { horizontal: "center", vertical: "middle" };
  applyBorder(cell);
};

export const buildSixTabBenefitsWorkbook = async (data) => {
  const wb = new ExcelJS.Workbook();
  wb.creator = "POD-360 Platform";
  wb.lastModifiedBy = "Langara College LCP Team";
  wb.created = new Date();
  wb.modified = new Date();

  const exportDateStr = new Date().toISOString().slice(0, 10);
  const drivers = Array.isArray(data.scorecard) ? data.scorecard : [];
  const allKpis = drivers.flatMap((d) =>
    (d.kpis || []).map((k) => ({
      driverId: d.driverId,
      driverName: d.name,
      priority: d.strategicPriority || "Human Capacity",
      ...k
    }))
  );
  const ragSummary = data.ragSummary || computeRagSummary(allKpis, data.siteOverrideRag || "Auto");
  const siteCounts = data.programSiteRagCounts || { green: 1, amber: 0, red: 0, total: 1 };

  // =========================================================================
  // TAB 1: Executive Overview_ReadMe
  // =========================================================================
  const ws1 = wb.addWorksheet("Executive Overview_ReadMe");

  ws1.mergeCells("A1:F1");
  ws1.getCell("A1").value = "LANGARA COLLABORATION PLATFORM (LCP) | PID 6738";
  ws1.getCell("A1").font = { name: "Segoe UI", size: 14, bold: true, color: { argb: "FFFFFF" } };
  ws1.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "E65100" } };
  ws1.getCell("A1").alignment = { vertical: "middle", indent: 1 };
  ws1.getRow(1).height = 32;

  const siteDisplayName = data.businessUnit || "Privacy & Records Management (PRM)";
  const projDisplayName = data.projectName || "Project 1 — Admin Group 1";

  ws1.mergeCells("A2:F2");
  ws1.getCell("A2").value = `${projDisplayName} — ${siteDisplayName}`;
  ws1.getCell("A2").font = { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFF" } };
  ws1.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F57C00" } };
  ws1.getCell("A2").alignment = { vertical: "middle", indent: 1 };
  ws1.getRow(2).height = 24;

  ws1.mergeCells("A3:F3");
  ws1.getCell("A3").value =
    `Organization: ${data.orgName || "Langara College"}   |   Business Unit: ${siteDisplayName}   |   Active Gate: Checkpoint ${data.activeCheckpointNumber || 2}   |   Export Date: ${exportDateStr}`;
  ws1.getCell("A3").font = { name: "Segoe UI", size: 9.5, italic: true, color: { argb: "334155" } };
  ws1.getCell("A3").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7ED" } };
  ws1.getCell("A3").alignment = { vertical: "middle", indent: 1 };
  ws1.getRow(3).height = 20;

  // Section 1: ReadMe
  ws1.mergeCells("A5:F5");
  ws1.getCell("A5").value = "1. READ THIS FIRST — WHAT THIS TRACKER IS AND HOW TO READ IT";
  ws1.getCell("A5").font = { name: "Segoe UI", size: 10.5, bold: true, color: { argb: "FFFFFF" } };
  ws1.getCell("A5").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
  ws1.getCell("A5").alignment = { vertical: "middle", indent: 1 };
  ws1.getRow(5).height = 24;

  ws1.mergeCells("A6:F6");
  ws1.getCell("A6").value =
    `This tracker is the post-go-live benefits review of the ${siteDisplayName} SharePoint site. Each Technical M365 Audit KPI and Survey Question is tracked separately under its linked Benefit (B1–B9) with threshold-driven Green / Amber / Red status (no blended averages). Unquantified & N/A KPIs appear as Grey and are excluded from the Green %. Site Overall RAG: >=75% Green = Green, 50–74% = Amber, <50% = Red (with optional Benefits Owner override).`;
  ws1.getCell("A6").font = { name: "Segoe UI", size: 9.5, color: { argb: "1E293B" } };
  ws1.getCell("A6").alignment = { vertical: "middle", wrapText: true, indent: 1 };
  ws1.getRow(6).height = 46;
  applyBorder(ws1.getCell("A6"));

  // Tab Guide
  ws1.mergeCells("A7:F7");
  ws1.getCell("A7").value = "WHAT YOU ARE ABOUT TO READ — THE 6 WORKBOOK TABS";
  ws1.getCell("A7").font = { name: "Segoe UI", size: 10, bold: true, color: { argb: "FFFFFF" } };
  ws1.getCell("A7").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
  ws1.getCell("A7").alignment = { vertical: "middle", indent: 1 };
  ws1.getRow(7).height = 22;

  const tabGuide = [
    ["Tab", "What it shows"],
    [
      "Benefits Scorecard",
      "Every KPI & Survey Question mapped separately to B1–B9 with Description, Baseline, Current Value, Variance, Target, live RAG Status, and live COUNTIF summary formulas."
    ],
    [
      "Benefits Map & StratAlignment",
      "Rolls B1–B9 KPI-level RAG counts up to Langara's 3 Strategic Priorities — Human Capacity, Technology Utilization, and Campus Development."
    ],
    [
      "Needs Attention",
      "Steering Committee focus areas, each with severity, business impact, and prescribed remediation action."
    ],
    [
      "Source_Technical M365 Audit",
      "Tenant-level before/after measurements (Nov 5, 2026): folder structure, ROT, duplicates, storage, filenames, Purview labelling, and permissions."
    ],
    [
      "Source_Survey Results",
      "16 survey questions on a 1–5 Likert scale (Floor 3.0, Target 4.0) with site-owner qualitative observations."
    ]
  ];
  tabGuide.forEach((tg, i) => {
    const rNum = 8 + i;
    ws1.mergeCells(`B${rNum}:F${rNum}`);
    const r = ws1.getRow(rNum);
    r.getCell(1).value = tg[0];
    r.getCell(2).value = tg[1];
    r.height = i === 0 ? 22 : 26;
    const isHdr = i === 0;
    r.getCell(1).font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "0F172A" } };
    r.getCell(2).font = { name: "Segoe UI", size: 9.5, bold: isHdr, color: { argb: "1E293B" } };
    r.getCell(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: isHdr ? "F1F5F9" : "FFF8FAFC" }
    };
    r.getCell(2).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: isHdr ? "F1F5F9" : "FFFFFF" }
    };
    r.getCell(1).alignment = { vertical: "middle", indent: 1 };
    r.getCell(2).alignment = { vertical: "middle", wrapText: true, indent: 1 };
    for (let c = 1; c <= 6; c++) applyBorder(r.getCell(c));
  });

  // Section 2: Program Snapshot
  ws1.mergeCells("A15:F15");
  ws1.getCell("A15").value = "2. PROGRAM SNAPSHOT & SITE RAG SUMMARY";
  ws1.getCell("A15").font = { name: "Segoe UI", size: 10.5, bold: true, color: { argb: "FFFFFF" } };
  ws1.getCell("A15").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
  ws1.getCell("A15").alignment = { vertical: "middle", indent: 1 };
  ws1.getRow(15).height = 24;

  const snapRows = [
    [
      "Active Review Stage",
      `Checkpoint ${data.activeCheckpointNumber || 2} (Hypercare / Op Readiness)`,
      "Site Overall RAG",
      `${ragSummary.effectiveRag} (${ragSummary.greenPct}% KPIs Green)`
    ],
    [
      "Site Owners",
      1,
      "KPI RAG Breakdown",
      `${ragSummary.green} Green • ${ragSummary.amber} Amber • ${ragSummary.red} Red • ${ragSummary.notQuantified + ragSummary.na} Grey (Excl.)`
    ],
    [
      "Site Members",
      1,
      "Program Site Roll-Up",
      `${siteCounts.total} Site(s): ${siteCounts.green} Green • ${siteCounts.amber} Amber • ${siteCounts.red} Red`
    ],
    [
      "Total Team",
      { formula: "B17+B18", result: 2 },
      "Benefits Owner Override",
      data.siteOverrideRag || "Auto (>=75% Green Rule)"
    ],
    ["Go-Live", data.goLiveDate || "June 2, 2026", "Compliance", "BC FIPPA Baseline Enforced"],
    [
      "Enablement",
      /PRM|Privacy/i.test(siteDisplayName)
        ? "100% Staff Trained (2/2 PRM)"
        : "Pending Site Enablement Review",
      "Report Export Date",
      exportDateStr
    ]
  ];
  snapRows.forEach((sr, i) => {
    const rNum = 16 + i;
    ws1.mergeCells(`B${rNum}:C${rNum}`);
    ws1.mergeCells(`E${rNum}:F${rNum}`);
    const r = ws1.getRow(rNum);
    r.height = 22;
    r.getCell(1).value = sr[0];
    r.getCell(2).value = sr[1];
    r.getCell(4).value = sr[2];
    r.getCell(5).value = sr[3];
    [1, 4].forEach((c) => {
      r.getCell(c).font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "0F172A" } };
      r.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F1F5F9" } };
      r.getCell(c).alignment = { vertical: "middle", indent: 1 };
    });
    [2, 5].forEach((c) => {
      r.getCell(c).font = {
        name: "Segoe UI",
        size: 9.5,
        bold: i === 0 && c === 5,
        color: { argb: "1E293B" }
      };
      r.getCell(c).alignment = { vertical: "middle", indent: 1 };
    });
    for (let c = 1; c <= 6; c++) applyBorder(r.getCell(c));
  });

  // Section 3: Checkpoints Roadmap
  ws1.mergeCells("A23:F23");
  ws1.getCell("A23").value = "3. STAGE-GATE BENEFIT CHECKPOINTS ROADMAP";
  ws1.getCell("A23").font = { name: "Segoe UI", size: 10.5, bold: true, color: { argb: "FFFFFF" } };
  ws1.getCell("A23").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
  ws1.getCell("A23").alignment = { vertical: "middle", indent: 1 };
  ws1.getRow(23).height = 24;

  const cpHdr = ws1.getRow(24);
  cpHdr.values = [
    "Checkpoint #",
    "Review Phase Name",
    "Target Review Date",
    "KPI RAG Snapshot",
    "Stage Status",
    "Review Gate Notes & Milestones"
  ];
  cpHdr.height = 22;
  cpHdr.eachCell((c) => {
    c.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "FFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "334155" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    applyBorder(c);
  });

  (data.checkpoints || []).forEach((cp, idx) => {
    const r = ws1.getRow(25 + idx);
    const snapText =
      cp.status === "ACTIVE"
        ? `${ragSummary.greenPct}% Green (${ragSummary.green}G/${ragSummary.amber}A/${ragSummary.red}R)`
        : cp.checkpointNumber === 1
          ? "n/a (Baseline)"
          : "TBC";
    r.values = [
      `Checkpoint ${cp.checkpointNumber}`,
      cp.name,
      cp.targetDate,
      snapText,
      cp.status,
      cp.notes || ""
    ];
    r.height = 22;
    r.eachCell((c, ci) => {
      c.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: ci === 1 || cp.status === "ACTIVE",
        color: { argb: "0F172A" }
      };
      c.alignment = {
        vertical: "middle",
        horizontal: ci >= 3 && ci <= 5 ? "center" : "left",
        wrapText: true
      };
      applyBorder(c);
    });
  });

  // Section 4 & 5: Governance Methodology & Thresholds
  const secStart = 25 + (data.checkpoints?.length || 5) + 1;
  ws1.mergeCells(`A${secStart}:F${secStart}`);
  ws1.getCell(`A${secStart}`).value =
    "4. RAG PERFORMANCE THRESHOLDS & TECHNICAL TARGETS (ADMIN CONFIGURABLE)";
  ws1.getCell(`A${secStart}`).font = {
    name: "Segoe UI",
    size: 10.5,
    bold: true,
    color: { argb: "FFFFFF" }
  };
  ws1.getCell(`A${secStart}`).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "0F172A" }
  };
  ws1.getCell(`A${secStart}`).alignment = { vertical: "middle", indent: 1 };
  ws1.getRow(secStart).height = 24;

  const thHdr = ws1.getRow(secStart + 1);
  thHdr.values = [
    "Governance Dimension",
    "Green (On Track)",
    "Amber (Monitor)",
    "Red (Needs Attention)",
    "Current Realized Value",
    "Steering Verification Status"
  ];
  thHdr.height = 22;
  thHdr.eachCell((c, ci) => {
    const bg = ci === 2 ? "1E824C" : ci === 3 ? "FCB511" : ci === 4 ? "C0392B" : "F1F5F9";
    const fg = ci >= 2 && ci <= 4 ? "FFFFFF" : "0F172A";
    c.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: fg } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    applyBorder(c);
  });

  (data.governanceConfig?.thresholds || []).forEach((t, idx) => {
    const r = ws1.getRow(secStart + 2 + idx);
    const isOldDriverAvg = /Driver Performance/i.test(t.title || "");
    const title = isOldDriverAvg ? "Site Overall RAG (% KPIs Green)" : t.title;
    const greenCond = isOldDriverAvg ? ">= 75% KPIs Green" : t.greenCondition;
    const amberCond = isOldDriverAvg ? "50% - 74% KPIs Green" : t.amberCondition;
    const redCond = isOldDriverAvg ? "< 50% KPIs Green" : t.redCondition;
    const valStr = isOldDriverAvg
      ? `${ragSummary.greenPct}% Green (${ragSummary.effectiveRag})`
      : String(t.currentValue || "");
    const isRed =
      /\bRED\b/i.test(valStr) ||
      valStr.startsWith("0% Labelled") ||
      (isOldDriverAvg && ragSummary.effectiveRag === "Red");
    const verifyStatus = isRed ? "Remediation Required (Priority 1)" : "Benchmark Satisfied";
    r.values = [title, greenCond, amberCond, redCond, valStr, verifyStatus];
    r.height = 22;
    r.eachCell((c, ci) => {
      c.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: ci === 1 || ci === 5,
        color: { argb: "0F172A" }
      };
      c.alignment = {
        vertical: "middle",
        horizontal: ci >= 2 && ci <= 5 ? "center" : "left",
        wrapText: true
      };
      applyBorder(c);
      if (ci === 5) {
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: isRed ? "F8D7D3" : "D4EDDA" }
        };
      }
    });
  });

  ws1.columns = [
    { width: 28 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
    { width: 26 },
    { width: 34 }
  ];

  // =========================================================================
  // TAB 2: Benefits Scorecard (Suzanna's Exact 13-Column KPI-Level Model + Live COUNTIF/IF Formulas)
  // =========================================================================
  const ws2 = wb.addWorksheet("Benefits Scorecard", {
    views: [{ showGridLines: true, state: "frozen", ySplit: 3 }]
  });

  ws2.mergeCells("A1:M1");
  ws2.getCell("A1").value =
    "KPI DETAIL BY BENEFIT — ONE ROW PER KPI / SURVEY QUESTION, MAPPED TO STRATEGIC BENEFITS (B1 – B9)";
  ws2.getCell("A1").font = { name: "Segoe UI", size: 12.5, bold: true, color: { argb: "FFFFFF" } };
  ws2.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "E65100" } };
  ws2.getCell("A1").alignment = { vertical: "middle", indent: 1 };
  ws2.getRow(1).height = 28;

  ws2.mergeCells("A2:M2");
  ws2.getCell("A2").value =
    "Each Technical M365 Audit KPI and Survey Question stands on its own with a threshold-driven RAG status (no blended averages). Grey ('Not Quantified' / 'N/A') rows are excluded from the Green %. Site Overall RAG: >=75% Green = Green, 50–74% = Amber, <50% = Red.";
  ws2.getCell("A2").font = { name: "Segoe UI", size: 9, italic: true, color: { argb: "334155" } };
  ws2.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7ED" } };
  ws2.getCell("A2").alignment = { vertical: "middle", indent: 1 };
  ws2.getRow(2).height = 20;

  const scHdr = ws2.getRow(3);
  scHdr.values = [
    "Benefit ID",
    "Benefit Name",
    "KPI / Survey Question",
    "Description",
    "KPI Source",
    "Baseline (Pre-Migration)",
    "Current Value",
    "Change / Variance",
    "Target / Floor",
    "Status / Finding",
    "Mapping Basis",
    "RAG Status",
    "RAG Basis"
  ];
  scHdr.height = 26;
  scHdr.eachCell((c) => {
    c.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "FFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    applyBorder(c);
  });

  const firstKpiRow = 4;
  allKpis.forEach((k, idx) => {
    const rNum = firstKpiRow + idx;
    const r = ws2.getRow(rNum);
    r.values = [
      k.driverId,
      k.driverName,
      k.name,
      k.description || "",
      k.source || k.category || "Technical M365 Audit",
      k.baseline || "n/a",
      k.actualValue || "",
      k.variance || "n/a",
      k.thresholdRule || "",
      k.finding || "",
      k.mappingBasis || "",
      k.ragStatus || "Not Quantified",
      k.ragBasis || ""
    ];
    r.height = 34;
    r.eachCell((c, ci) => {
      c.font = { name: "Segoe UI", size: 9, bold: ci === 1 || ci === 7, color: { argb: "0F172A" } };
      c.alignment = {
        vertical: "middle",
        horizontal: ci === 1 || ci === 6 || ci === 7 || ci === 8 || ci === 12 ? "center" : "left",
        wrapText: true
      };
      applyBorder(c);
      if (ci === 12) styleRagCell(c, k.ragStatus);
    });
  });

  const lastKpiRow = Math.max(firstKpiRow, firstKpiRow + allKpis.length - 1);

  // Live COUNTIF & Site RAG Formula Block
  const sumStart = lastKpiRow + 2;
  const sh = ws2.getRow(sumStart);
  sh.getCell(3).value = "RAG Summary (Live Excel Formulas)";
  sh.getCell(4).value = "Count / Value";
  sh.getCell(5).value = "Rule / Transparency Note";
  [3, 4, 5].forEach((ci) => {
    sh.getCell(ci).font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "FFFFFF" } };
    sh.getCell(ci).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
    sh.getCell(ci).alignment = {
      horizontal: ci === 4 ? "center" : "left",
      vertical: "middle",
      indent: ci === 4 ? 0 : 1
    };
    applyBorder(sh.getCell(ci));
  });
  sh.height = 22;

  const summaryFormulaRows = [
    {
      label: "Green",
      formula: `COUNTIF($L$${firstKpiRow}:$L$${lastKpiRow},"Green")`,
      result: ragSummary.green,
      note: "Target met or exceeded",
      bg: "1E824C",
      fg: "FFFFFF"
    },
    {
      label: "Amber",
      formula: `COUNTIF($L$${firstKpiRow}:$L$${lastKpiRow},"Amber")`,
      result: ragSummary.amber,
      note: "Above floor / improving toward target",
      bg: "FCB511",
      fg: "000000"
    },
    {
      label: "Red",
      formula: `COUNTIF($L$${firstKpiRow}:$L$${lastKpiRow},"Red")`,
      result: ragSummary.red,
      note: "Below floor / needs immediate attention",
      bg: "C0392B",
      fg: "FFFFFF"
    },
    {
      label: "Grey (Not Quantified / N/A)",
      formula: `COUNTIF($L$${firstKpiRow}:$L$${lastKpiRow},"Not Quantified")+COUNTIF($L$${firstKpiRow}:$L$${lastKpiRow},"N/A")`,
      result: (ragSummary.notQuantified || 0) + (ragSummary.na || 0),
      note: "Excluded from Green / Amber / Red denominator",
      bg: "E2E8F0",
      fg: "334155"
    },
    {
      label: "% KPIs Green (Quantified Only)",
      formula: `IF((D${sumStart + 1}+D${sumStart + 2}+D${sumStart + 3})>0,D${sumStart + 1}/(D${sumStart + 1}+D${sumStart + 2}+D${sumStart + 3}),0)`,
      result: (ragSummary.greenPct || 0) / 100,
      note: "Green / (Green + Amber + Red)",
      bg: "FFF7ED",
      fg: "F15A22",
      numFmt: "0%"
    },
    {
      label: "Auto-Calculated Site RAG",
      formula: `IF(D${sumStart + 5}>=0.75,"Green",IF(D${sumStart + 5}>=0.5,"Amber","Red"))`,
      result: ragSummary.autoRag || "Green",
      note: ">=75% Green | 50–74% Amber | <50% Red",
      bg: "D4EDDA",
      fg: "1E824C"
    },
    {
      label: "Benefits Owner Override",
      formula: null,
      result: data.siteOverrideRag || "Auto",
      note: data.siteOverrideReason || "Auto rule active unless overridden by Benefits Owner",
      bg: "F8FAFC",
      fg: "0F172A"
    }
  ];

  summaryFormulaRows.forEach((sr, idx) => {
    const r = ws2.getRow(sumStart + 1 + idx);
    r.height = 22;
    r.getCell(3).value = sr.label;
    r.getCell(3).font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: sr.fg } };
    r.getCell(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: sr.bg } };
    r.getCell(3).alignment = { vertical: "middle", indent: 1 };
    applyBorder(r.getCell(3));

    r.getCell(4).value = sr.formula ? { formula: sr.formula, result: sr.result } : sr.result;
    if (sr.numFmt) r.getCell(4).numFmt = sr.numFmt;
    r.getCell(4).font = { name: "Segoe UI", size: 10, bold: true, color: { argb: "0F172A" } };
    r.getCell(4).alignment = { horizontal: "center", vertical: "middle" };
    applyBorder(r.getCell(4));

    r.getCell(5).value = sr.note;
    r.getCell(5).font = { name: "Segoe UI", size: 9, italic: true, color: { argb: "475569" } };
    r.getCell(5).alignment = { vertical: "middle", indent: 1 };
    applyBorder(r.getCell(5));
  });

  ws2.autoFilter = `A3:M${lastKpiRow}`;
  ws2.columns = [
    { width: 11 },
    { width: 26 },
    { width: 34 },
    { width: 44 },
    { width: 20 },
    { width: 15 },
    { width: 16 },
    { width: 15 },
    { width: 22 },
    { width: 34 },
    { width: 26 },
    { width: 16 },
    { width: 38 }
  ];

  // =========================================================================
  // TAB 3: Benefits Map & StratAlignment (KPI-Level RAG Roll-Up per Priority)
  // =========================================================================
  const ws3 = wb.addWorksheet("Benefits Map & StratAlignment", {
    views: [{ showGridLines: true, state: "frozen", ySplit: 4 }]
  });

  ws3.mergeCells("A2:G2");
  ws3.getCell("A2").value =
    "BENEFITS MAP — REVISED LANGARA STRATEGIC ALIGNMENT & KPI-LEVEL RAG ROLL-UP";
  ws3.getCell("A2").font = { name: "Segoe UI", size: 12.5, bold: true, color: { argb: "FFFFFF" } };
  ws3.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F15A22" } };
  ws3.getCell("A2").alignment = { vertical: "middle", indent: 1 };
  ws3.getRow(2).height = 28;

  ws3.mergeCells("A4:G4");
  ws3.getCell("A4").value =
    "1. STRATEGIC PRIORITY KPI-LEVEL RAG ROLL-UP (PRIMARY ALIGNMENT — NO BLENDED AVERAGES)";
  ws3.getCell("A4").font = { name: "Segoe UI", size: 10, bold: true, color: { argb: "FFFFFF" } };
  ws3.getCell("A4").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
  ws3.getCell("A4").alignment = { vertical: "middle", indent: 1 };
  ws3.getRow(4).height = 22;

  const pHdr = ws3.getRow(5);
  pHdr.values = [
    "Langara Strategic Priority",
    "Mapped Benefits",
    "Green KPIs",
    "Amber KPIs",
    "Red KPIs",
    "Grey (Excluded)",
    "% KPIs Green"
  ];
  pHdr.height = 22;
  pHdr.eachCell((c) => {
    c.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "0F172A" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F1F5F9" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    applyBorder(c);
  });

  // Compute Strategic Priority KPI-level RAG roll-up directly from the active site's drivers
  const priorityOrder = ["Human Capacity", "Technology Utilization", "Campus Development"];
  const sitePriorityRollup = priorityOrder.map((prio) => {
    const matched = drivers.filter((d) => (d.strategicPriority || "Human Capacity") === prio);
    const prioKpis = matched.flatMap((d) => d.kpis || []);
    const pRag = computeRagSummary(prioKpis, "Auto");
    return {
      priority: prio,
      driverIds: matched.map((d) => d.driverId),
      ...pRag
    };
  });

  sitePriorityRollup.forEach((pr, idx) => {
    const r = ws3.getRow(6 + idx);
    r.values = [
      pr.priority,
      `${(pr.driverIds || []).join(", ")} (${(pr.driverIds || []).length} benefits)`,
      pr.green,
      pr.amber,
      pr.red,
      (pr.notQuantified || 0) + (pr.na || 0),
      `${pr.greenPct}%`
    ];
    r.height = 22;
    r.eachCell((c, ci) => {
      c.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: ci === 1 || ci === 7,
        color: { argb: "0F172A" }
      };
      c.alignment = {
        horizontal: ci >= 3 ? "center" : "left",
        vertical: "middle",
        indent: ci < 3 ? 1 : 0
      };
      applyBorder(c);
    });
  });

  ws3.mergeCells("A10:G10");
  ws3.getCell("A10").value =
    "2. DETAILED BENEFITS MAP — STRATEGIC PRIORITY ALIGNMENT & MEASURABLE KPIS";
  ws3.getCell("A10").font = { name: "Segoe UI", size: 10, bold: true, color: { argb: "FFFFFF" } };
  ws3.getCell("A10").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
  ws3.getCell("A10").alignment = { vertical: "middle", indent: 1 };
  ws3.getRow(10).height = 22;

  const bmHdr = ws3.getRow(11);
  bmHdr.values = [
    "Supports Strategic Priority of:",
    "Benefit ID & Name",
    "Green",
    "Amber",
    "Red",
    "Measurable KPIs",
    "Operational Verification Evidence"
  ];
  bmHdr.height = 22;
  bmHdr.eachCell((c) => {
    c.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "0F172A" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F1F5F9" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    applyBorder(c);
  });

  const order = ["B1", "B4", "B6", "B8", "B2", "B5", "B7", "B3", "B9"];
  const ordered = [
    ...order.map((id) => drivers.find((d) => d.driverId === id)).filter(Boolean),
    ...drivers.filter((d) => !order.includes(d.driverId))
  ];
  ordered.forEach((d, idx) => {
    const drvRag = computeRagSummary(d.kpis || [], "Auto");
    const r = ws3.getRow(12 + idx);
    r.values = [
      d.strategicPriority,
      `${d.driverId} ${d.name}`,
      drvRag.green,
      drvRag.amber,
      drvRag.red,
      d.measurableKpis || "",
      d.evidence || ""
    ];
    r.height = 28;
    r.eachCell((c, ci) => {
      c.font = { name: "Segoe UI", size: 9.5, bold: ci <= 2, color: { argb: "0F172A" } };
      c.alignment = {
        vertical: "middle",
        horizontal: ci >= 3 && ci <= 5 ? "center" : "left",
        wrapText: true
      };
      applyBorder(c);
    });
  });

  ws3.columns = [
    { width: 24 },
    { width: 34 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 42 },
    { width: 42 }
  ];

  // =========================================================================
  // TAB 4: Needs Attention
  // =========================================================================
  const ws4 = wb.addWorksheet("Needs Attention", {
    views: [{ showGridLines: true, state: "frozen", ySplit: 4 }]
  });
  ws4.mergeCells("A2:G2");
  ws4.getCell("A2").value = "STEERING COMMITTEE FOCUS AREAS & ACTION RECOMMENDATIONS";
  ws4.getCell("A2").font = { name: "Segoe UI", size: 12.5, bold: true, color: { argb: "FFFFFF" } };
  ws4.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "E65100" } };
  ws4.getCell("A2").alignment = { vertical: "middle", indent: 1 };
  ws4.getRow(2).height = 28;

  const naHdr = ws4.getRow(4);
  naHdr.values = [
    "Action ID",
    "Focus Category",
    "Severity",
    "Security Health Status",
    "Observed Issue",
    "Business Impact",
    "Prescribed Action Recommendation"
  ];
  naHdr.height = 24;
  naHdr.eachCell((c) => {
    c.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "FFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    applyBorder(c);
  });

  (data.needsAttention || []).forEach((na, idx) => {
    const r = ws4.getRow(5 + idx);
    r.values = [
      na.id,
      na.category || na.title,
      na.severity,
      na.healthStatus,
      na.issue,
      na.impact,
      na.recommendation
    ];
    r.height = 46;
    r.eachCell((c, ci) => {
      c.font = { name: "Segoe UI", size: 9.5, bold: ci <= 3, color: { argb: "0F172A" } };
      c.alignment = {
        vertical: "middle",
        horizontal: ci === 1 || ci === 3 || ci === 4 ? "center" : "left",
        wrapText: true
      };
      applyBorder(c);
    });
  });
  ws4.columns = [
    { width: 12 },
    { width: 24 },
    { width: 14 },
    { width: 18 },
    { width: 38 },
    { width: 36 },
    { width: 42 }
  ];

  // =========================================================================
  // TAB 5: Source_Technical M365 Audit (All 11 Clean Metrics — Zero #REF! / Zero Stray Chars)
  // =========================================================================
  const ws5 = wb.addWorksheet("Source_Technical M365 Audit", {
    views: [{ showGridLines: true, state: "frozen", ySplit: 4 }]
  });
  ws5.mergeCells("A2:F2");
  ws5.getCell("A2").value = "PRM SHAREPOINT & MICROSOFT 365 TECHNICAL AUDIT (Nov 5, 2026)";
  ws5.getCell("A2").font = { name: "Segoe UI", size: 12.5, bold: true, color: { argb: "FFFFFF" } };
  ws5.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "E65100" } };
  ws5.getCell("A2").alignment = { vertical: "middle", indent: 1 };
  ws5.getRow(2).height = 28;

  const taHdr = ws5.getRow(4);
  taHdr.values = [
    "Technical Metric Dimension",
    "Pre-Migration Baseline",
    "Post-Migration Current",
    "Variance / Change",
    "Target Goal",
    "Technical Governance Finding"
  ];
  taHdr.height = 24;
  taHdr.eachCell((c) => {
    c.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "FFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    applyBorder(c);
  });

  DEFAULT_TECHNICAL_AUDIT_ROWS.forEach((tr, idx) => {
    const r = ws5.getRow(5 + idx);
    r.values = [tr.metric, tr.baseline, tr.current, tr.variance, tr.target, tr.finding];
    r.height = 24;
    r.eachCell((c, ci) => {
      c.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: ci === 1 || ci === 4,
        color: { argb: "0F172A" }
      };
      c.alignment = {
        vertical: "middle",
        horizontal: ci >= 2 && ci <= 4 ? "center" : "left",
        wrapText: true
      };
      applyBorder(c);
    });
  });
  ws5.columns = [
    { width: 38 },
    { width: 20 },
    { width: 22 },
    { width: 18 },
    { width: 24 },
    { width: 48 }
  ];

  // =========================================================================
  // TAB 6: Source_Survey Results
  // =========================================================================
  const ws6 = wb.addWorksheet("Source_Survey Results", {
    views: [{ showGridLines: true, state: "frozen", ySplit: 4 }]
  });
  ws6.mergeCells("A2:G2");
  ws6.getCell("A2").value = "PRM POST-IMPLEMENTATION SURVEY EMPIRICAL RESULTS (n=2, Nov 4, 2026)";
  ws6.getCell("A2").font = { name: "Segoe UI", size: 12.5, bold: true, color: { argb: "FFFFFF" } };
  ws6.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "E65100" } };
  ws6.getCell("A2").alignment = { vertical: "middle", indent: 1 };
  ws6.getRow(2).height = 28;

  ws6.mergeCells("A3:G3");
  ws6.getCell("A3").value =
    "One PRM Site Owner & One Site Member • Directional feedback on 1–5 Agreement scale (Floor: 3.0, Target: 4.0)";
  ws6.getCell("A3").font = { name: "Segoe UI", size: 9, italic: true, color: { argb: "334155" } };
  ws6.getCell("A3").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7ED" } };
  ws6.getCell("A3").alignment = { vertical: "middle", indent: 1 };
  ws6.getRow(3).height = 20;

  const sqHdr = ws6.getRow(4);
  sqHdr.values = [
    "Domain",
    "Survey Question (Exact Wording)",
    "Benefit Link",
    "Site Owner",
    "Site Member",
    "Mean (1–5)",
    "Floor Status"
  ];
  sqHdr.height = 24;
  sqHdr.eachCell((c) => {
    c.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: "FFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "0F172A" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    applyBorder(c);
  });

  const surveyRows =
    Array.isArray(data.surveyQuestions) && data.surveyQuestions.length > 0
      ? data.surveyQuestions
      : DEFAULT_SURVEY_QUESTIONS;

  surveyRows.forEach((sq, idx) => {
    const r = ws6.getRow(5 + idx);
    r.values = [
      sq.domain || "General",
      sq.question || "",
      sq.benefitLink || "B8",
      sq.siteOwnerScore ?? "-",
      sq.siteMemberScore ?? "-",
      Number(sq.meanScore) || 4.0,
      sq.floorStatus || "On Target"
    ];
    r.height = 24;
    r.eachCell((c, ci) => {
      c.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: ci === 1 || ci === 6,
        color: { argb: "0F172A" }
      };
      c.alignment = { vertical: "middle", horizontal: ci >= 3 ? "center" : "left", wrapText: true };
      applyBorder(c);
    });
  });

  ws6.columns = [
    { width: 22 },
    { width: 48 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 18 }
  ];

  return await wb.xlsx.writeBuffer();
};
