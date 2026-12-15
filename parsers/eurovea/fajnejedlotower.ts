import * as cheerio from "cheerio";
import axios from "axios";
import { format } from "date-fns";
import { sk } from "date-fns/locale";
import Tesseract from "tesseract.js";

import { IMenuItem } from "../IMenuItem";
import { IParser } from "../IParser";
import "../parserUtil";

const DAY_NAMES = ["Pondelok", "Utorok", "Streda", "Stvrtok", "Štvrtok", "Piatok"];
const LETTER_PATTERN = /\p{L}/u;
const LOWERCASE_WORD_PATTERN = /\p{Ll}/u;

function buildTowerDatePattern(dayNum: number | string): string {
    return `${dayNum}\\s*\\.?\\s*(?:\\p{L}+|\\d{1,2}(?:\\s*\\.\\s*\\d{4})?)`;
}

function isDateInPrintedWeekRange(rawText: string, date: Date): boolean {
    const rangeMatch = rawText.match(/\b(\d{1,2})\s*\.?\s*[-–—]\s*(\d{1,2})\s*\.?\s*(\p{L}+)\s*(\d{4})?/iu);
    if (!rangeMatch) {
        return false;
    }

    const monthName = rangeMatch[3].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const monthPrefixes = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
    const month = monthPrefixes.findIndex(prefix => monthName.startsWith(prefix));
    const year = Number(rangeMatch[4]) || date.getFullYear();

    return month >= 0 && year === date.getFullYear() && date.getMonth() === month &&
        date.getDate() >= Number(rangeMatch[1]) && date.getDate() <= Number(rangeMatch[2]);
}

function normalizeWeekday(day: string): string {
    return day.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const DAY_TOKEN_PREFIXES = ["pon", "uto", "utr", "str", "stv", "pia"];
// The mangled weekday name is the first word of the header line; anchoring on
// the line start avoids matching dish lines that merely contain a day-like
// fragment (e.g. "str" inside "Zeleninová").
const DAY_START_REGEX = new RegExp(
    `^\\s*[|„\"']*(?:${DAY_TOKEN_PREFIXES.join("|")})[a-záäčďéíĺľňóôŕšťúýž]{1,9}\\b`,
    "iu"
);
const MONTH_PREFIXES = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

function looksLikeDayHeaderLine(line: string): boolean {
    if (!DAY_START_REGEX.test(line)) {
        return false;
    }

    const normalized = normalizeWeekday(line);
    return MONTH_PREFIXES.some(prefix => new RegExp(`\\b${prefix}`, "u").test(normalized)) ||
        /\d/.test(normalized);
}

function looksLikeJunkLine(line: string): boolean {
    const letters = (line.match(/\p{L}/gu) ?? []).length;
    if (letters === 0) {
        return true;
    }

    const words = line.split(/\s+/).filter(word => /\p{L}/u.test(word));
    if (words.length < 5) {
        return false;
    }

    // OCR noise is dominated by all-uppercase fragments (e.g. "SINREDASI SB
    // dec en Ena EE VN Oms SEN NOE ONY EN v"), unlike real dish lines.
    const uppercaseWords = words.filter(word => /\p{Lu}/u.test(word) && !/\p{Ll}/u.test(word));
    const lowercaseLetters = (line.match(/\p{Ll}/gu) ?? []).length;

    return uppercaseWords.length >= 4 ||
        (letters >= 20 && lowercaseLetters / letters < 0.1);
}

// A mangled day header: mostly-uppercase noise that still contains a month
// fragment or a date-like token, e.g. "SINREDASI SB dec en Ena EE VN Oms".
function looksLikeJunkHeaderLine(line: string): boolean {
    if (!looksLikeJunkLine(line)) {
        return false;
    }

    const normalized = normalizeWeekday(line);
    return MONTH_PREFIXES.some(prefix => new RegExp(`\\b${prefix}`, "u").test(normalized)) ||
        /\b\d{1,2}\s*[./]\s*\d{0,2}/.test(normalized);
}

function normalizeDishText(str: string): string {
    if (!str) {
        return "";
    }

    return str
        .replace(/^[\s\p{P}\p{S}]+/u, "")
        .replace(/["]+$/g, "")
        .replace(/\s+a$/g, "")
        .replace(/^\p{Lu}\p{Ll}{0,2}\s+(?=\p{Lu}\p{Ll}{2,})/u, "")
        .replace(/\s*\((?:\d{1,2}\s*,\s*)*\d{1,2}\)\s*(?:\p{L}{1,6})?\s*$/gu, "")
        .replace(/\s*\((?:\d{1,2}\s*,\s*)*\d{1,2}\)\s*(?:\p{L}{1,3})?\s*$/gu, "")
        .replace(/\s+\d{1,2}(?:\s*,\s*\d{1,2})+\s*$/g, "")
        .removeAlergens?.()
        .removeOCRArtifacts?.()
        .replace(/\s+(?:\p{Lu}{2,})(?:\s+\p{Lu}\p{Ll}{1,2})?\s*$/gu, "")
        .replace(/\s*\((?:\d{1,2}\s*,\s*)*\d{1,2}\)\s*(?:\p{L}{1,3})?\s*$/gu, "")
        .replace(/\s+\d{1,2}(?:\s*,\s*\d{1,2})+\s*$/g, "")
        .removeMetrics?.()
        .replace(/\s{2,}/g, " ")
        .trim()
        .capitalizeFirstLetter?.();
}

function findDaySection(rawText: string, date: Date): string {
    const dayNum = date.getDate();
    const dayName = format(date, "EEEE", { locale: sk });
    const dateToken = buildTowerDatePattern(dayNum);
    const dayRegex = new RegExp(
        `(${DAY_NAMES.join("|")})\\s*[^\\d\\r\\n|]{0,8}\\|?\\s*${dateToken}`,
        "iu"
    );
    const dateOnlyRegex = new RegExp(`(?:^|[\\r\\n])[^\\d.\\r\\n]{0,24}\\b${dateToken}`, "iu");
    const dayMatch = dayRegex.exec(rawText) ?? dateOnlyRegex.exec(rawText);
    const expectedDay = normalizeWeekday(dayName);
    const expectedDayVariants = DAY_NAMES.filter(day => normalizeWeekday(day) === expectedDay);
    const weekdayOnlyMatch = !dayMatch && isDateInPrintedWeekRange(rawText, date)
        ? new RegExp(`(?:${expectedDayVariants.join("|")})\\b`, "iu").exec(rawText)
        : null;

    // OCR often mangles both the weekday name and the date digits in the day
    // header. Fall back to the day index inside the printed week range: the
    // header line carries a mangled day name that still starts with the
    // weekday's first letters, and the sheet's week order matches it.
    let fallbackStartIdx: number | undefined;
    if (!dayMatch && !weekdayOnlyMatch && isDateInPrintedWeekRange(rawText, date)) {
        const targetDayIndex = date.getDay() - 1; // 0 = Monday, matches DAY_NAMES order
        const lines = rawText.split(/\r?\n/);
        let offset = 0;
        for (const line of lines) {
            if (looksLikeDayHeaderLine(line)) {
                const normalizedLine = normalizeWeekday(line);
                const headerDayIndex = DAY_NAMES.findIndex(day => normalizedLine.startsWith(normalizeWeekday(day).slice(0, 3)));
                if (headerDayIndex >= 0 && headerDayIndex === targetDayIndex) {
                    fallbackStartIdx = offset;
                    break;
                }
            }
            offset += line.length + 1;
        }
    }

    if (fallbackStartIdx === undefined && !dayMatch && !weekdayOnlyMatch) {
        console.error(`[FajneJedloTower parser] Day section not found in OCR for ${format(date, "yyyy-MM-dd")} (${dayName}).`);
        return "";
    }

    const startIdx = dayMatch?.index ?? weekdayOnlyMatch?.index ?? fallbackStartIdx ?? 0;
    const matchedDay = dayMatch?.[1] ?? weekdayOnlyMatch?.[0];
    let endIdx = rawText.length;

    for (const day of DAY_NAMES) {
        if (matchedDay && normalizeWeekday(day) === normalizeWeekday(matchedDay)) {
            continue;
        }

        const nextDayRegex = new RegExp(
            `${day}\\s*[^\\d\\r\\n|]{0,8}\\|?\\s*${buildTowerDatePattern("\\d+")}`,
            "iu"
        );
        const nextDayMatch = nextDayRegex.exec(rawText.slice(startIdx + 1));
        if (nextDayMatch) {
            endIdx = Math.min(endIdx, startIdx + 1 + nextDayMatch.index);
        }
    }

    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);
    const nextDateRegex = new RegExp(
        `(?:^|[\\r\\n])[^\\d.\\r\\n]{0,24}\\b${buildTowerDatePattern(nextDate.getDate())}`,
        "iu"
    );
    const nextDateMatch = nextDateRegex.exec(rawText.slice(startIdx + 1));
    if (nextDateMatch) {
        endIdx = Math.min(endIdx, startIdx + 1 + nextDateMatch.index);
    }

    // No boundary detector may fire on mangled OCR headers (e.g. the next day's
    // header recognized as noise). Always cut the section at the next header-like
    // or junk-header-like line so the following day's items do not leak in.
    const lines = rawText.slice(startIdx + 1).split(/\r?\n/);
    let offset = 0;
    for (const line of lines) {
        if (offset > 0 && (looksLikeDayHeaderLine(line) || looksLikeJunkHeaderLine(line))) {
            endIdx = Math.min(endIdx, startIdx + 1 + offset);
            break;
        }
        offset += line.length + 1;
    }

    return rawText.slice(startIdx, endIdx);
}

function normalizeLine(line: string): string {
    return line
        .replace(/^P([12])\s*[:>.]?\s*/i, "Polievka $1: ")
        .replace(/^(?:LH|L1|I1)\s+/i, "MENU 1: ")
        .replace(/^([1-4])\s*[:.)]?\s*(?=\p{Lu})/u, "MENU $1: ")
        .replace(/^([1-4])(?=\p{Lu})/u, "MENU $1: ")
        // OCR frequently reads the "3:" menu label as "S:" or a stray "S ".
        .replace(/^S\s*[:.]?\s+(?=\p{Lu}\p{Ll})/u, "MENU 3: ")
        .replace(/^EX\s*[:>.]?\s*/i, "Exklusiv: ")
        .replace(/[\u201C\u201D\u201E"]/g, "")
        .replace(/\bRolievka\b/gi, "Polievka")
        .replace(/\bME\s*NU\b/gi, "MENU")
        .replace(/\bPENU\b/gi, "MENU")
        .replace(/ExKlus[^\s:]*/giu, "Exklusiv")
        .replace(/Bxklus[^\s:]*/giu, "Exklusiv")
        .replace(/\bMENU\s*T:/gi, "MENU 1:")
        .replace(/\bMENU\s*T\b/gi, "MENU 1")
        .replace(/\bMENU\s*\$?3:/gi, "MENU 3:")
        .replace(/\bMENU\s*4:/gi, "MENU 4:")
        .replace(/^.*?\bPolievka\b/i, "Polievka")
        .replace(/^.*?\bMENU\b/i, "MENU")
        .replace(/^.*?\bExklusiv\b/i, "Exklusiv")
        .replace(/^[^\p{L}0-9]+/gu, "")
        .replace(/\s{2,}/g, " ")
        .trim();
}

function extractLabeledText(line: string, type: "soup" | "main" | "special"): string | undefined {
    const patterns = {
        soup: /^Polievka\s*\d*\s*[:>]?\s*(.+)$/i,
        main: /^MENU(?:\s*(?:\d+|[TI]))?\s*[:>]?\s+(.+)$/i,
        special: /^Exklusiv\s*[:>]?\s*(.+)$/i
    };

    const match = line.match(patterns[type]);
    return match ? match[1].trim() : undefined;
}

function cleanupContinuationPrefix(line: string): string {
    return line
        .replace(/^[^\p{L}]+/gu, "")
        .replace(/^(?:\p{Lu}{1,6}\s+){1,4}/u, "")
        .replace(/\s{2,}/g, " ")
        .trim();
}

function looksLikeStandaloneMain(line: string): string | undefined {
    const candidate = cleanupContinuationPrefix(line)
        .replace(/^\p{Lu}\p{Ll}{0,2}\s+(?=\p{Lu}\p{Ll}{2,})/u, "");
    const candidateMatch = candidate.match(/(\p{Lu}\p{Ll}+(?:\s+[\p{L}\-.,]+){1,}.*)/u);
    if (!candidateMatch) {
        return undefined;
    }

    const standalone = candidateMatch[1].trim();
    if (!standalone || !LETTER_PATTERN.test(standalone)) {
        return undefined;
    }

    const firstWord = standalone.split(/\s+/)[0].toLocaleLowerCase("sk");
    const continuationStarters = new Set([
        "pečenou",
        "pečené",
        "pečená",
        "šalát",
        "hranolky",
        "jogurtový",
        "jogurtová",
        "jogurtove",
        "syr",
        "syrom",
        "omáčka",
        "omáčkou",
        "rukola",
        "zemiaky",
        "ryža",
        "tarhoňa",
        "mrkvou"
    ]);

    if (continuationStarters.has(firstWord)) {
        return undefined;
    }

    return standalone;
}

function finalizeItem(item: IMenuItem | undefined, items: IMenuItem[]): IMenuItem | undefined {
    if (!item) {
        return undefined;
    }

    const cleaned = normalizeDishText(item.text);
    if (cleaned) {
        items.push({
            ...item,
            text: cleaned
        });
    }

    return undefined;
}

function mergeContinuationItems(items: IMenuItem[]): IMenuItem[] {
    const merged: IMenuItem[] = [];
    const continuationStartRegex = /^(?:Pečenou|Čenou|Šalát|Hranolky|Jogurtov|Mrkvou|Syrom|Omáčkou|Rukola)\b/i;

    items.forEach(item => {
        const previous = merged[merged.length - 1];
        if (
            previous &&
            !previous.isSoup &&
            !item.isSoup &&
            continuationStartRegex.test(item.text)
        ) {
            previous.text = normalizeDishText(`${previous.text} ${item.text}`);
            return;
        }

        merged.push({ ...item });
    });

    return merged;
}

export function extractTowerMenuFromText(text: string, date: Date): IMenuItem[] {
    const daySection = findDaySection(text, date);
    if (!daySection) {
        return [];
    }

    const items: IMenuItem[] = [];
    let currentMain: IMenuItem | undefined;
    let currentKind: "main" | "special" | undefined;

    daySection
        .split(/\r?\n/)
        .map(normalizeLine)
        .filter(line => line.length > 0)
        .forEach(line => {
            if (/^(Pondelok|Utorok|Streda|Stvrtok|Štvrtok|Piatok)\b/i.test(line)) {
                currentMain = finalizeItem(currentMain, items);
                currentKind = undefined;
                return;
            }

            if (looksLikeJunkLine(line)) {
                return;
            }

            const soup = extractLabeledText(line, "soup");
            if (soup) {
                currentMain = finalizeItem(currentMain, items);
                currentKind = undefined;
                items.push({ isSoup: true, text: normalizeDishText(soup), price: 0 });
                return;
            }

            const main = extractLabeledText(line, "main");
            if (main) {
                currentMain = finalizeItem(currentMain, items);
                currentMain = { isSoup: false, text: main, price: 0 };
                currentKind = "main";
                return;
            }

            const special = extractLabeledText(line, "special");
            if (special) {
                currentMain = finalizeItem(currentMain, items);
                currentMain = { isSoup: false, text: special, price: 0 };
                currentKind = "special";
                return;
            }

            const standaloneMain = currentKind === "main" ? looksLikeStandaloneMain(line) : undefined;
            if (standaloneMain) {
                currentMain = finalizeItem(currentMain, items);
                currentMain = { isSoup: false, text: standaloneMain, price: 0 };
                currentKind = "main";
                return;
            }

            if (!currentMain) {
                return;
            }

            const continuation = cleanupContinuationPrefix(line);
            if (!continuation || !LOWERCASE_WORD_PATTERN.test(continuation)) {
                return;
            }

            currentMain.text += ` ${continuation}`;
        });

    finalizeItem(currentMain, items);
    return mergeContinuationItems(items).filter(item => item.text.length > 0);
}

export class FajneJedloTower implements IParser {
    public async parse(html: string, date: Date, doneCallback: (menu: IMenuItem[]) => void): Promise<void> {
        try {
            const $ = cheerio.load(html);
            const imageElem = $("section#content img").first();
            const imageUrl = imageElem.attr("src");
            if (!imageUrl) {
                throw new Error("Menu image not found in HTML");
            }

            const fullUrl = imageUrl.startsWith("http") ? imageUrl : `https://fajnejedlo.sk${imageUrl}`;
            const response = await axios.get(fullUrl, { responseType: "arraybuffer" });
            const ocrResult = await Tesseract.recognize(response.data, "slk");
            doneCallback(extractTowerMenuFromText(ocrResult.data.text, date));
        } catch (e) {
            if (e instanceof Error) {
                console.error("[FajneJedloTower parser] Error:", e.stack || e.message);
            } else {
                console.error("[FajneJedloTower parser] Error:", e);
            }

            doneCallback([]);
        }
    }
}
