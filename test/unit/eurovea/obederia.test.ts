import "../../../parsers/parserUtil";
import { expect } from "chai";

import { getLocationBySlug } from "../../../locations";
import { TestHelper } from "../../helpers/TestHelper";

describe("Eurovea Obederia", () => {
    const html = `
        <div class="day-wrapper"><div class="day-title">Pondelok (30.03.2026)</div></div>
        <div>Polievka: 0,33 l Zeleninová polievka so zemiakmi a ligurčerkom 9</div>
        <div class="price">1,50 €</div>
        <div>0,33 l Šošovicová polievka na kyslo s čerstvým kôprom 1,7,12</div>
        <div class="price">1,50 €</div>
        <div>Jedlo 1: 350 g Bryndzové pirohy s opraženou slaninou alebo mladou cibuľkou, pažítková smotana 1,3,7</div>
        <div class="price">6,90 €</div>
        <div>Cena menu = cena jedla + polievka v cene</div>
        <div class="price">0,60 €</div>
        <div class="day-wrapper"><div class="day-title">Utorok (31.03.2026)</div></div>
    `;

    it("adds Obederia to eurovea and parses soups without keeping the surcharge row", (done) => {
        const restaurant = getLocationBySlug("eurovea")?.restaurants.find(x => x.name === "OBEDERIA");

        expect(restaurant, "restaurant missing from eurovea config").to.not.equal(undefined);
        if (!restaurant) {
            return;
        }

        expect(restaurant.urlFactory(TestHelper.createMockDate("2026-03-30"))).to.equal(
            "https://menucka.sk/denne-menu/bratislava/obederia-bratislava"
        );

        restaurant.parser.parse(html, TestHelper.createMockDate("2026-03-30"), menu => {
            expect(menu).to.have.length(3);
            expect(menu[0]).to.deep.include({
                isSoup: true,
                text: "Zeleninová polievka so zemiakmi a ligurčerkom",
                price: 1.5
            });
            expect(menu[1]).to.deep.include({
                isSoup: true,
                text: "Šošovicová polievka na kyslo s čerstvým kôprom",
                price: 1.5
            });
            expect(menu[2]).to.deep.include({
                isSoup: false,
                text: "Bryndzové pirohy s opraženou slaninou alebo mladou cibuľkou, pažítková smotana",
                price: 6.9
            });
            done();
        });
    });

    it("does not mark mains containing 'krémove' as soup (real menu 15.12.2026)", (done) => {
        const restaurant = getLocationBySlug("eurovea")?.restaurants.find(x => x.name === "OBEDERIA");
        expect(restaurant).to.not.equal(undefined);
        if (!restaurant) {
            return;
        }

        const html = `
            <div class="col-xs-12 col-sm-12"><div class="day-title"><p style="float: left; margin: 0;">Utorok (15.12.2026)</p></div></div>` +
            "<div class=\"col-xs-10 col-sm-10\">Polievka:	0,33 l	Šošovicová polievka s klobásou 9 </div><div class=\"col-xs-2 col-sm-2 price\">1,50&nbsp;€</div>" +
            "<div class=\"col-xs-10 col-sm-10\">0,33 l	Mrkvový krém s kokosovým mliekom </div><div class=\"col-xs-2 col-sm-2 price\">1,50&nbsp;€</div>" +
            "<div class=\"col-xs-10 col-sm-10\">Jedlo 1:	200 g	Hubový paprikáš, trojfarebná ryža </div><div class=\"col-xs-2 col-sm-2 price\">6,90&nbsp;€</div>" +
            "<div class=\"col-xs-10 col-sm-10\">Jedlo 2:	120 g	Segedínsky guláš, domáca parená knedľa 1,12 </div><div class=\"col-xs-2 col-sm-2 price\">7,20&nbsp;€</div>" +
            "<div class=\"col-xs-10 col-sm-10\">Jedlo 3:	120 g	Grilované kuracie prsia, omáčka z kajenskeho korenia, pečené zemiaky 7 </div>" +
            "<div class=\"col-xs-2 col-sm-2 price\">7,90&nbsp;€</div>" +
            "<div class=\"col-xs-10 col-sm-10\">Jedlo 4:	150 g	Grilované kačacie prsia, cuketové krémove rizoto s brokolicou a hráškom, rukola 7 </div>" +
            "<div class=\"col-xs-2 col-sm-2 price\">8,90&nbsp;€</div>" +
            `<div class="col-xs-10 col-sm-10 menu-day-last">Cena menu = hlavný chod + polievka len za </div><div class="col-xs-2 col-sm-2 price menu-day-last">0,60&nbsp;€</div>
        `;

        restaurant.parser.parse(html, TestHelper.createMockDate("2026-12-15"), menu => {
            expect(menu).to.have.length(6);

            const soups = menu.filter(item => item.isSoup);
            expect(soups).to.have.length(2);
            expect(soups[0].text).to.contain("Šošovicová polievka");
            expect(soups[1].text).to.contain("Mrkvový krém");

            const duck = menu.find(item => item.text.includes("Grilované kačacie prsia"));
            expect(duck, "duck dish missing").to.not.equal(undefined);
            expect(duck!.isSoup, "duck main was wrongly marked as soup").to.equal(false);
            expect(duck!.price).to.equal(8.9);

            const goulash = menu.find(item => item.text.includes("Segedínsky guláš"));
            expect(goulash, "goulash dish missing").to.not.equal(undefined);
            expect(goulash!.text, "trailing allergen code ate the last letter").to.equal(
                "Segedínsky guláš, domáca parená knedľa"
            );

            done();
        });
    });
});
