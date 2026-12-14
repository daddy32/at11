at11
==========

Web application displaying daily menus of favorite restaurants at Patrónka, Bratislava.

Live application is running at [https://patronka.cloud.kozej.com/](https://patronka.cloud.kozej.com/).

Locations
---

- Canonical URLs are `/patronka` and `/eurovea`.
- `/` redirects to the default location.
- Shared server and frontend code stay in the project root.
- Location-specific metadata lives in `locations/`.
- Location-specific parsers live in `parsers/<slug>/`.
- Alternative menu source fetchers (Tavily extract, Instagram feeds) live in `fetchers/`.


Fork of at11 by Erni.

Original readme:
--

Simple web application that fetches daily lunch menus from popular restaurants near [ERNI Slovakia office](http://erni.sk).

Live application is running at [http://at11.azurewebsites.net/](http://at11.azurewebsites.net/).


Developer's installation instructions
---

This is a [Node.js](http://nodejs.org) powered application writen it [TypeScript](https://www.typescriptlang.org), so first you need to have Node.js up and running.

1. Get the source code by either [downloading a zip](https://github.com/at11/at11/archive/master.zip) or cloning this repo.
1. Change into directory with extracted/cloned sources `cd path/to/sources`.
1. Execute `npm install`. This might take a moment as all required dependecies need to be downloaded.
1. Execute `npm run build` to transpile typescript into javascript.
1. Execute `npm start`. This will prompt a few messages, last of them being `Done, listening on http://:::3000` and hang.
1. Navigate your browser to [http://localhost:3000](http://localhost:3000) and you should see today's menus.
1. You can execute `npm test` and `npx ts-mocha test/**/*.test.ts --exit` to run the tests and linter.

P.S.: [Visual Studio Code](https://code.visualstudio.com/) settings are included in the repo, so if you use it, you are all set up (including debugging). You need to do only first 3 steps, then launch VS Code in that directory (`code .`), hit *F5*, lean back and relax...

Contributing
---
Feel free to [fork the repo](https://help.github.com/articles/fork-a-repo), make improvements and create a pull request.
