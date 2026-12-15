import "../../../parsers/parserUtil";
import { expect } from "chai";
import { extractTowerMenuFromText } from "../../../parsers/eurovea/fajnejedlotower";

describe("Fajne Jedlo Tower Parser (14.-18. dec 2026 regression)", () => {
    // OCR text of TOWER_tyzdnove_menu_14_18_12_FB_IG-scaled.jpg, trimmed to the
    // Tuesday section plus the mangled Wednesday header (junk line) and the
    // Wednesday soups that leaked into Tuesday's output.
    const ocrText = `S 14. — 18. DECEMBRA 2026 Ň Ý
PONBDEĽOK 149 decenm ben S o Na a REN s Be o
Polievka 1: — Sedliacka šošovicová polievka s údenou klobásou a majoránom (9)
Polievka 2: Zeleninová polievka s domácimi špenátovými haluškami (1,3)
1: Kuracie medailóniky na šampiňónoch a údenej slaninke, jemná horčicová omáčka, ryža (10)
UTOROK 5 de cem em 5 ar Sk oa ON a 9% kč va Se AS
Polievka 1: — Čínska ostrokyslá polievka s kuracím mäsom, zeleninou a vajíčkom (3,6,9)
Polievka 2: — Tradičná česká kulajda s lesnými hubami (7)
1: Kuracie prsia na spôsob talianskej piccaty s citrónom, kaparami a petržlenovou vňaťou, ryža (7)
2: Pomaly varené hovädzie mäso v jemnej kôprovej omáčke, domáca parená knedľa (1,3,7)
S Pečená bravčová roláda plnená špenátom a sušenými paradajkami, tarhoňa, prírodná šťava (1,3)
4: Chrumkavé cícerové placky s pečenými zemiakovými mesiačikmi, grilovanou cuketou a
paprikovým dipom
EX: Grilovaný morčací steak s provensálskym ratatouille, zemiakové pyré, tymianová šťava (7)
SINREDASI SB dec en Ena EE VN Oms SEN NOE ONY EN v JC
Polievka 1: — Poctivý hovädzí vývar s mäsom, zeleninou a domácimi rezancami (1,3,9)
Polievka 2: Polievka z červenej šošovice s opečeným tofu a koriandrom (6)
`;

    it("Tuesday menu has no em-dash bullets, no junk, and no next-day leak", () => {
        const date = new Date(2026, 11, 15);
        const items = extractTowerMenuFromText(ocrText, date);

        expect(items.map(item => item.text)).to.deep.equal([
            "Čínska ostrokyslá polievka s kuracím mäsom, zeleninou a vajíčkom",
            "Tradičná česká kulajda s lesnými hubami",
            "Kuracie prsia na spôsob talianskej piccaty s citrónom, kaparami a petržlenovou vňaťou, ryža",
            "Pomaly varené hovädzie mäso v jemnej kôprovej omáčke, domáca parená knedľa",
            "Pečená bravčová roláda plnená špenátom a sušenými paradajkami, tarhoňa, prírodná šťava",
            "Chrumkavé cícerové placky s pečenými zemiakovými mesiačikmi, grilovanou cuketou a paprikovým dipom",
            "Grilovaný morčací steak s provensálskym ratatouille, zemiakové pyré, tymianová šťava"
        ]);

        expect(items.every(item => !item.text.startsWith("—"))).to.equal(true);
        expect(items.some(item => /SINREDASI/.test(item.text))).to.equal(false);
        expect(items.some(item => /Poctivý hovädzí vývar/.test(item.text))).to.equal(false);
        expect(items.some(item => /šošovice/.test(item.text))).to.equal(false);
    });
});