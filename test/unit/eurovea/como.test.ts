import "../../../parsers/parserUtil";
import { expect } from "chai";
import fs from "fs";
import path from "path";

import { Como } from "../../../parsers/eurovea/como";
import { TestHelper } from "../../helpers/TestHelper";

describe("Como Parser", () => {
    let parser: Como;
    let mockDate: Date;

    beforeEach(() => {
        parser = new Como();
        mockDate = TestHelper.createMockDate("2026-03-30");
    });

    afterEach(() => {
        TestHelper.cleanupMocks();
    });

    it("parses the captured Menucka page into a soup and two mains", (done) => {
        const html = fs.readFileSync(
            path.join(__dirname, "../../samples/como-menucka-2026-03-29.html"),
            "utf-8"
        );

        parser.parse(html, mockDate, menu => {
            expect(menu).to.have.length(3);

            const soup = menu.find(item => item.isSoup);
            expect(soup).to.not.equal(undefined);
            expect(soup?.text).to.include("Šampiňónový krém s kyslou smotanou");
            expect(soup?.text).to.include("krutóny");
            expect(soup?.text).to.not.include("[* 1, 7, 9]");
            expect(soup?.text).to.not.include("s hlavným jedlom");
            expect(soup?.price).to.equal(3.5);

            const burger = menu.find(item => item.text.includes("Burger s trhaným hovädzím mäsom"));
            expect(burger).to.not.equal(undefined);
            expect(burger?.text).to.include("čedar");
            expect(burger?.text).to.not.include("[* 1, 3, 7, 11, 12]");
            expect(burger?.text).to.not.include("|");
            expect(burger?.price).to.equal(13.9);

            const pasta = menu.find(item => item.text.includes("Maccheroni pomodoro"));
            expect(pasta).to.not.equal(undefined);
            expect(pasta?.text).to.include("sušené paradajky");
            expect(pasta?.price).to.equal(11.9);

            done();
        });
    });

    it("removes inline allergens and paired portion sizes from the current Menucka layout", (done) => {
        const html = `
            <div class="col-xs-12 col-sm-12"><div class="day-title"><p>Pondelok (14.12.2026)</p></div></div>
            <div class="col-xs-10 col-sm-10">Polievka: Zeleninová polievka s ligurčekom, špenátové halušky (1, 3, 9), 0,25 l (samostatne)</div>
            <div class="col-xs-2 col-sm-2 price">3,50&nbsp;€</div>
            <div class="col-xs-10 col-sm-10">s hlavným jedlom</div>
            <div class="col-xs-2 col-sm-2 price">1,80&nbsp;€</div>
            <div class="col-xs-10 col-sm-10">Hovädzí burger, prosciutto crudo, syr provolone, domáce hranolčeky (1, 3, 7, 10, 11, 12), 450 g / 130 g</div>
            <div class="col-xs-2 col-sm-2 price">14,90&nbsp;€</div>
            <div class="col-xs-10 col-sm-10">Risotto primavera, cuketa, hliva, pecorino (7, 9, 12), 350 g</div>
            <div class="col-xs-2 col-sm-2 price">11,90&nbsp;€</div>
        `;
        const liveDate = TestHelper.createMockDate("2026-12-14");

        parser.parse(html, liveDate, menu => {
            expect(menu).to.have.length(3);

            expect(menu[0].text).to.equal("Polievka: zeleninová polievka s ligurčekom, špenátové halušky");
            expect(menu[0].price).to.equal(3.5);
            expect(menu[0].isSoup).to.equal(true);

            expect(menu[1].text).to.equal("Hovädzí burger, prosciutto crudo, syr provolone, domáce hranolčeky");
            expect(menu[1].price).to.equal(14.9);

            expect(menu[2].text).to.equal("Risotto primavera, cuketa, hliva, pecorino");
            expect(menu[2].price).to.equal(11.9);

            menu.forEach(item => {
                expect(item.text).to.not.match(/\(\s*\d/);
                expect(item.text).to.not.match(/\d+\s*g\b/);
            });

            done();
        });
    });
});
