import "../../../parsers/parserUtil";
import { expect } from "chai";

import { BrasserieLaMarine } from "../../../parsers/eurovea/brasserielamarine";
import { TestHelper } from "../../helpers/TestHelper";

describe("Brasserie La Marine Parser", () => {
    let parser: BrasserieLaMarine;
    let mockDate: Date;

    beforeEach(() => {
        parser = new BrasserieLaMarine();
        mockDate = TestHelper.createMockDate("2026-03-30");
    });

    afterEach(() => {
        TestHelper.cleanupMocks();
    });

    it("parses the current SME menu structure with section labels but no prices", (done) => {
        const html = `
            <div class="dnesne_menu">
                <h2>Obedové menu Pondelok (30.03.2026)</h2>
                <div class="jedlo_polozka"><div class="left"><b>Polievka</b></div></div>
                <div class="jedlo_polozka"><div class="left">Hubový krém s tymianom</div></div>
                <div class="jedlo_polozka"><div class="left"><b>Hlavné jedlo</b></div></div>
                <div class="jedlo_polozka"><div class="left">Kurací supreme s kukuričným pyré, smotanovo-horčicová omáčka</div></div>
            </div>
        `;

        parser.parse(html, mockDate, menu => {
            expect(menu).to.have.length(2);

            expect(menu[0].isSoup).to.equal(true);
            expect(menu[0].text).to.equal("Hubový krém s tymianom");
            expect(Number.isNaN(menu[0].price)).to.equal(true);

            expect(menu[1].isSoup).to.equal(false);
            expect(menu[1].text).to.equal("Kurací supreme s kukuričným pyré, smotanovo-horčicová omáčka");
            expect(Number.isNaN(menu[1].price)).to.equal(true);
            done();
        });
    });

    it("removes slash-delimited allergens and portion sizes from the official daily menu", (done) => {
        const html = `
            <div id="dailymenu">
                <p class="daily-details">Price 12,90&euro; / 16,90&euro;</p>
                <h4 class="restaurant-menu-day">Pondelok</h4>
                <p class="daily-date">14.12.2026</p>
                <p class="daily-description">Cviklový hummus s čiernymi olivami a pečeným pita chlebom /1,7,11/ 120g</p>
                <p class="daily-description">Grilované kuracie prsia s kožou, dusený krémový špenát a lyonské zemiaky /7/ 200g</p>
                <h4 class="restaurant-menu-day">Utorok</h4>
                <p class="daily-date">15.12.2026</p>
                <p class="daily-description">Šošovicová polievka s údeným mäsom a kyslou smotanou /7/ 0,4L</p>
            </div>
        `;
        const liveDate = TestHelper.createMockDate("2026-12-14");

        parser.parse(html, liveDate, menu => {
            expect(menu).to.have.length(2);
            expect(menu[0].text).to.equal("Cviklový hummus s čiernymi olivami a pečeným pita chlebom");
            expect(menu[1].text).to.equal("Grilované kuracie prsia s kožou, dusený krémový špenát a lyonské zemiaky");
            expect(menu[1].price).to.equal(16.9);

            menu.forEach(item => {
                expect(item.text).to.not.match(/\/\s*\d/);
                expect(item.text).to.not.match(/\d+\s*(?:g|l)\b/i);
            });

            done();
        });
    });
});
