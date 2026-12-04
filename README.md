<p align="center"><a href="https://chenxiachan.github.io/open-energy-map/"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/banner-dark.png">
  <img src="assets/readme/banner-light.png" alt="Open Energy Map: building energy you can trace to its source. Dot maps of real 100 m cells: heating demand per m² in Munich (orange) and cooling demand per m² in Singapore (blue)">
</picture></a></p>

<p align="center">An interactive web map that estimates the energy demand of buildings from open data, building by building:<br>heating in Munich, cooling and electricity in Singapore.<br>Results are given as ranges rather than single numbers, and every input can be traced back to its source.</p>

<p align="center">
  <a href="https://chenxiachan.github.io/open-energy-map/"><img alt="Open the map" src="https://img.shields.io/badge/Open_the_map_%E2%86%92-6b5ce7?style=for-the-badge" width="198"></a>
</p>

<p align="center"><a href="https://chenxiachan.github.io/open-energy-map/"><b>chenxiachan.github.io/open-energy-map</b></a><br>
Runs in the browser, no installation or account. The switch at the top left changes the city. Click any building, or start with<br><b>Munich</b>: <a href="https://chenxiachan.github.io/open-energy-map/#b=w34107320@48.150707,11.573651">Schellingstraße 51</a> (an apartment block in Maxvorstadt) or the <a href="https://chenxiachan.github.io/open-energy-map/#b=w10053349@48.148842,11.567965">TUM main building</a><br><b>Singapore</b>: <a href="https://chenxiachan.github.io/open-energy-map/?city=sg#b=w764434028@1.302473,103.908659">HDB Blk 62 Marine Drive</a> (a public housing block of 1975) or <a href="https://chenxiachan.github.io/open-energy-map/?city=sg#b=w47345029@1.278429,103.848879">71 Robinson</a> (an office building with its measured energy use).</p>

<p align="center">
  <a href="https://youtu.be/90e-aEyOkDE"><img alt="Video, 1 min" src="https://img.shields.io/badge/video-1_min-e08a3c?style=flat-square&logo=youtube&logoColor=white"></a>
  <a href="#citation-and-licence"><img alt="Licence: PolyForm Noncommercial 1.0.0 and CC BY-NC 4.0" src="https://img.shields.io/badge/licence-PolyForm_NC_%C2%B7_CC_BY--NC-59636e?style=flat-square"></a>
  <img alt="Languages: English, German, Chinese" src="https://img.shields.io/badge/languages-EN_%C2%B7_DE_%C2%B7_%E4%B8%AD%E6%96%87-59636e?style=flat-square">
</p>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

<p align="center">
  <a href="https://youtu.be/90e-aEyOkDE"><img src="assets/readme/video.jpg" width="760" alt="Video: Open Energy Map: Munich, from one building to the whole city (1 min, YouTube)"></a><br>
  <sub>From one building to the whole city · 1 min on YouTube</sub>
</p>

> [!NOTE]
> This is a research prototype and a work in progress. The results are estimates for reference only. They do not replace an energy performance certificate or an on-site assessment.

## Aligning open data, building by building

Every building on the map is a place where open datasets meet that were made for other purposes: an outline drawn by OpenStreetMap volunteers, a 3D model from the surveying office, a census grid, an hourly weather record, a public housing register. Open Energy Map aligns them one building at a time and runs the same energy model on every building. A result can be read for one building, its street and the whole city, and every input leads back to the dataset, the document and the page it comes from.

The project grew in six major updates. Each one brought more data into this alignment, or a way to see and check what the alignment gives.

<p align="center"><a href="https://chenxiachan.github.io/open-energy-map/"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/features-dark.jpg">
  <img src="assets/readme/features-light.jpg" alt="Four views of the map: one building with its 3D model and ranges, the table of inputs with their sources, the city layer of heating demand per m², and the 3D street view">
</picture></a></p>

| | Update | What is aligned | What it gives |
|---|---|---|---|
| 1 | [Munich, the first city](#update-1) | OpenStreetMap, Bavarian LoD2, Zensus 2022, ERA5, the German building typology | Heating demand, final energy, CO₂ and peak load of 205,491 heated buildings |
| 2 | [Every input traceable](#update-2) | The source tier, document and page of every input; the user's bills | P10–P90 ranges, Bayesian calibration, the data that would narrow a range most, exports |
| 3 | [Street level](#update-3) | Mapillary photos, LoD2 buildings, DGM1 terrain, DOP40 orthophotos, single trees | Photos that show the selected building, a walk through its street |
| 4 | [Singapore, a cooling climate](#update-4) | OpenStreetMap, HDB, URA, BCA, GlobalBuildingAtlas, ERA5 corrected to Changi and Solargis | Cooling demand and electricity by end use of 120,595 buildings |
| 5 | [For AI agents](#update-5) | The same model and its sources, served over MCP | Building energy an agent can quote with its sources |
| 6 | [Sun, shading and PV](#update-6) (new) | Neighbours, weather, solar geometry and roof planes, facade by facade | Equivalent PV area, one bounce of reflection, a source and a calculation for every number |

<a name="update-1"></a>
## 1. Munich, the first city

*November 2026.* The OpenStreetMap outline is matched to the Bavarian LoD2 building model, which gives height, roof shape and storeys where it covers the outline; party walls come from the touching neighbours. The building's 100 m census cell gives a prior for its construction age and heating carrier, the age class gives U-values and air tightness from the German residential typology, and an hourly 5R1C model after ISO 13790 runs on ERA5 weather.

| Data | Provider | Used for | Licence |
|---|---|---|---|
| [Building outlines, tags and addresses](https://www.openstreetmap.org/copyright) | © OpenStreetMap contributors, snapshot of 2026-11-21 | outline, use, address search | ODbL 1.0 |
| [LoD2 building models](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2) | Bayerische Vermessungsverwaltung | height, roof, storeys, building ids | CC BY 4.0 |
| [Zensus 2022 on the 100 m grid](https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Zensus2022/_inhalt.html) | Statistische Ämter des Bundes und der Länder | construction age, heating carrier, dwelling floor area | dl-de/by-2-0 |
| [Hourly weather](https://open-meteo.com/en/docs/historical-weather-api) | Open-Meteo, ERA5 and ERA5-Land of the Copernicus Climate Change Service, 2010–2025 | a typical year (from 2010–2024), and the actual year of a bill | CC BY 4.0 |
| [German residential building typology](https://www.iwu.de/fileadmin/publikationen/gebaeudebestand/episcope/2015_IWU_LogaEtAl_Deutsche-Wohngeb%C3%A4udetypologie.pdf) | IWU, TABULA / EPISCOPE (2015) | U-values and retrofit shares by age class | cited |
| Use profiles, reference area, final energy | DIN V 18599-10, [GEG 2024](https://www.gesetze-im-internet.de/geg/) | schedules of non-residential buildings, GEG reference area, primary energy and CO₂ | cited |

Results are compared with the bills of the [Heizspiegel München 2018](https://web.archive.org/web/20240416131550/https://www.heizspiegel.de/fileadmin/hs/khsp/muenchen/Heizspiegel_Muenchen_2018_Abrechnungsjahr_2016_web.pdf#page=4) and with the consumption certificates of public buildings.

- **Building model.** Click any building or search an address: heating demand, final energy, CO₂ and peak load, each as a P10–P90 range.
- **Heat balance.** Losses and gains by element, also on the 3D facades, with the sun at any hour of the year.
- **City layer.** 205,491 heated buildings summed on 27,287 cells of the 100 m census grid, including the heat demand density for municipal heat planning. No colour stands for a single address.

<a name="update-2"></a>
## 2. Every input traceable

*November 2026.* Each input carries a source tier (observed, published table, calibrated, assumed, user input) and the document and page it comes from, and a link opens the document there. The inputs are drawn from their ranges, so every result is a P10–P90 range, and the page shows which inputs the range comes from and which data would narrow it most. Every result opens as a calculation chain down to the inputs and coefficients behind it.

| Information | Source | Used for |
|---|---|---|
| Tables, standards and studies behind each input | listed with document and page in [data/archetypes_sources.md](data/archetypes_sources.md) (Munich) and [data/archetypes_sg_sources.md](data/archetypes_sg_sources.md) (Singapore), and at the bottom of the start page | the source tier and range of every input |
| Annual bills | entered by the user on the page; nothing leaves the browser | Bayesian calibration: sequential Monte Carlo with adaptive tempering and pCN moves |

- **Bills and retrofit.** Bills narrow the ranges of one building. Retrofit measures (in Munich insulation, windows and heat pumps) are compared on the same model, with the same draws.
- **Export (Munich).** EnergyPlus (IDF, EPW) and [CityGML Energy ADE 3.0](https://github.com/tudelft3d/Energy_ADE), with the range and source tier of every input.

<a name="update-3"></a>
## 3. Street level

*November 2026.* Street-level photos within 60 m are picked by casting each camera ray against the buildings: those that hit the selected building before any neighbour come first. A first-person walk leads through the streets around the building. In Munich it is built from LoD2 buildings, the DGM1 terrain, DOP40 orthophotos and single trees; in Singapore from the outlines at the heights of the energy model and the trees mapped in OpenStreetMap.

| Data | Provider | Used for | Licence |
|---|---|---|---|
| [Street-level photos](https://www.mapillary.com/) | Mapillary contributors, loaded at run time | photos of the selected building | CC BY-SA 4.0 |
| [DGM1 terrain](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1) | Bayerische Vermessungsverwaltung | ground of the walk (Munich) | CC BY 4.0 |
| [DOP40 orthophotos](https://geodaten.bayern.de/opengeodata/) | Bayerische Vermessungsverwaltung | ground texture of the walk (Munich) | CC BY 4.0 |
| [Single trees](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=einzelbaeume) | Bayerische Vermessungsverwaltung | trees of the walk (Munich) | CC BY 4.0 |
| [Textures](https://ambientcg.com/) | ambientCG | materials of the walk | CC0 1.0 |
| [Base map](https://openfreemap.org/) | OpenFreeMap, loaded at run time | the map | © OpenMapTiles, © OpenStreetMap contributors |

<a name="update-4"></a>
## 4. Singapore, a cooling climate

*November 2026.* Singapore is the second city and the first in a hot and humid climate. The OpenStreetMap outline is joined with the HDB property records, the URA Master Plan 2019 land use and satellite building heights; commercial buildings in the BCA listings bring their gross floor area, air-conditioning system and plant efficiency. The thermal model adds what cooling needs: the latent load of humid air, flats that air-condition the bedrooms at night and part of them on hot afternoons, and electricity by end use with the efficiency of each kind of air-conditioning plant.

| Data | Provider | Used for | Licence |
|---|---|---|---|
| [Building outlines, tags and addresses](https://download.geofabrik.de/asia/malaysia-singapore-brunei.html) | © OpenStreetMap contributors, Geofabrik extract of 2026-11-24 | outline, use, address search | ODbL 1.0 |
| [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) | HDB, via data.gov.sg | storeys, completion year, flats by type | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [HDB Existing Building](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) | HDB, via data.gov.sg | joining HDB blocks to the outlines | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [URA Master Plan 2019 Land Use](https://data.gov.sg/datasets/d_90d86daa5bfaa371668b84fa5f01424f/view) | URA, via data.gov.sg | type of the other buildings | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [Planning areas](https://data.gov.sg/datasets/d_4765db0e87b9c86336792efe8a1f7a66/view) and [subzones](https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view) | URA, via data.gov.sg | the island's outline and the regions of the checks | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| BCA building energy performance listings [2017–18](https://data.gov.sg/datasets/d_16e7a5921aef24f610f808b16d1480ce/view), [2019](https://data.gov.sg/datasets/d_58ef51877ac0e3018292f6de814af5f7/view), [2020](https://data.gov.sg/datasets/d_e86d8a219d0936dbb321ade068a381da/view) | BCA, via data.gov.sg | gross floor area, AC system and plant efficiency; the measured energy use shown beside the model | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [BCA Green Mark buildings](https://data.gov.sg/datasets/d_da116ef216e3fb501846e1c9faf7e683/view) | BCA, via data.gov.sg | matching the listed buildings to their outlines | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [Building heights, GlobalBuildingAtlas LoD1](https://github.com/zhu-xlab/GlobalBuildingAtlas) | Zhu et al. (2025) | heights where HDB and OpenStreetMap give none | CC BY-NC 4.0 |
| Census 2020, [population](https://data.gov.sg/datasets/d_7f243956483d5901f237e6f87b096636/view) and [households](https://data.gov.sg/datasets/d_388f9c61f437a588b47b008a012d13fa/view) by dwelling | SingStat, via data.gov.sg | floor area of private housing, the housing stock | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [Public holidays](https://data.gov.sg/datasets/d_8ef23381f9417e4d4254ee8b4dcdb176/view) | MOM, via data.gov.sg | schedules | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [Hourly weather](https://open-meteo.com/en/docs/historical-weather-api) | Open-Meteo, ERA5 and ERA5-Land, 2010–2025; dry bulb corrected to the Changi monthly climate of MSS; DHI and DNI split from GHI after Erbs et al. (1982) and scaled to the Solargis long-term mean of the [Global Solar Atlas](https://globalsolaratlas.info/) | a typical year and the actual years | CC BY 4.0 (ERA5) |

Used for calibration and checks, and not part of this repository:

| Data | Provider | Used for |
|---|---|---|
| [Building energy performance data 2022–2025](https://go.gov.sg/bca-bebr-data) | BCA | calibration of the commercial types, checked on held-out buildings and years |
| [Singapore Energy Statistics](https://www.ema.gov.sg/resources/singapore-energy-statistics/chapter3) | EMA | household electricity by planning area (calibration 2018–2019, check 2022–2024), island totals by sector |
| Household Energy Consumption Study 2017 (NEA press release of 5 May 2018) | NEA | the air-conditioning share of household electricity (24 %) as a prior |

- **Building model.** Cooling demand (sensible and latent), electricity by end use, CO₂ and peak cooling load, as P10–P90 ranges; buildings in the BCA listing show their published energy use beside the estimate.
- **Bills and retrofit.** Electricity bills of the building, one flat or the households of a block narrow the ranges; efficient air conditioning, solar control glazing, shading, roof insulation, LED lighting and a 25 °C set point are compared on the same model.
- **City layer.** 120,595 buildings on 100 m cells of the national grid (SVY21), including the cooling demand density for district cooling.

<a name="update-5"></a>
## 5. For AI agents

*November 2026.*

<p align="center"><img src="assets/readme/mcp-demo.gif" width="880" alt="Claude Code asks Open Energy Map about Schellingstraße 51 through MCP and answers with the range, the inputs that drive it and a what-if"></p>
<p align="center"><sub>A real Claude Code session, replayed (<a href="assets/readme/mcp-demo.mp4">MP4</a>). The question, the tool calls and the answer are as recorded; the tool results are summarized and the paths shortened.</sub></p>

The MCP server gives the model of one building as JSON: the range of every result, and the source tier and references of every input. It uses the same modules and data as the map, needs only Node.js 18 or later and runs offline on your machine (stdio), so any MCP client that runs local servers can use it. Clone the repository first:

```bash
git clone https://github.com/chenxiachan/open-energy-map.git && cd open-energy-map
```

**Claude Code**

```bash
claude mcp add open-energy-map -- node agent/oem.mjs mcp
```

This adds the server for the current folder; with `--scope user` and the absolute path of `agent/oem.mjs` it works in any folder. The one server covers both cities: the tools take a `city` argument, and a Singapore address, postcode or point selects Singapore by itself.

**Claude Desktop, Cursor, Windsurf, Gemini CLI** and most other clients take the same entry under `mcpServers` in their MCP configuration file:

```json
{
  "mcpServers": {
    "open-energy-map": { "command": "node", "args": ["/path/to/open-energy-map/agent/oem.mjs", "mcp"] }
  }
}
```

<details>
<summary>VS Code (Copilot agent mode), OpenAI Codex CLI</summary>

VS Code, in `.vscode/mcp.json`:

```json
{
  "servers": {
    "open-energy-map": { "type": "stdio", "command": "node", "args": ["/path/to/open-energy-map/agent/oem.mjs", "mcp"] }
  }
}
```

Codex CLI, in `~/.codex/config.toml`:

```toml
[mcp_servers.open-energy-map]
command = "node"
args = ["/path/to/open-energy-map/agent/oem.mjs", "mcp"]
```

The file names and keys are those the clients documented as of November 2026; check your client's documentation if they have changed. Web chat apps that only connect to remote (HTTP) servers cannot use it yet.
</details>

Then ask, for example: *How much heating energy does Schellingstraße 51 in Munich need, and how sure is that number?* or *How much electricity does HDB Blk 512 Hougang Avenue 10 in Singapore use for cooling?* The agent answers with the range, the inputs that drive it and their tiers, and a link to the building on the map. Tell it what you know (new windows, a heat pump) and it computes again with that as user input.

> [!TIP]
> **For an exact building, give its id instead of an address.** An address can name several buildings (a school and its sports hall), and the same street and number exist in several towns around Munich; the tool then returns the candidates instead of guessing. Two ids name one building: the [**OSM id**](https://www.openstreetmap.org/way/34107320) (`w34107320`, in the address bar of the map as `#b=w34107320@…` and behind *OSM ↗*) and the [**LoD2 id**](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2) (`DEBY_LOD2_4958835`, the `gml:id` of the Bavarian LoD2 CityGML, shown on hover over *LoD2 ↗* and in the geometry card of *Inputs & sources*).

<details>
<summary>Tools and command line</summary>

- `find_building` searches addresses and building names and returns OSM ids, postcodes and links to the map.
- `building_energy` returns the model of one building by OSM id, LoD2 id, point or address.

```bash
node agent/oem.mjs building --id w34107320
node agent/oem.mjs building --lod2 DEBY_LOD2_4958835 --assume refurbished.windows=yes --assume system=hp_air
node agent/oem.mjs energy-ade --address "Schellingstraße 51, München" --out schellingstr51.gml
node agent/oem.mjs building --city sg --address "blk 512 hougang ave 10"
```

The options, the identifiers and the fields of the result are in [agent/README.md](agent/README.md).
</details>

<a name="update-6"></a>
## 6. Sun, shading and PV

*December 2026, new.* The newest update aligns each building with its neighbours, the weather and the path of the sun, facade by facade and roof plane by roof plane. A card under the street photos shows, for each facade, the sun path over the outline of the surroundings, coloured by the share of the beam that reaches the facade; where the light on the windows comes from; one bounce of reflection from the ground, walls and roofs around; the effective irradiance for PV by month and hour; and the equivalent PV area of the windows, the walls and the roof, with pitched roofs split into the planes the 3D view draws.

| Input | Value or method | Source | Tier |
|---|---|---|---|
| Weather and neighbours | as in updates 1 and 4 | see there | data |
| Sun position | declination and equation of time by a Fourier series | Spencer (1971) | method |
| Sky diffuse | circumsolar part shaded with the beam, the rest isotropic | [Hay and Davies (1980)](https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.irradiance.haydavies.html) | literature |
| Reflectance of ground, walls and roofs | 0.2 each, diffuse; can be changed on the card | [EnergyPlus](https://bigladdersoftware.com/epx/docs/) default of Site:GroundReflectance and ShadingProperty:Reflectance | default |
| Incidence-angle modifier | a_r = 0.16; can be changed on the card | [Martin and Ruiz (2001)](https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.iam.martin_ruiz.html), the default of pvlib | literature |
| Roof planes | gable, hip or truncated hip, from the LoD2 or OpenStreetMap roof | the rules of the 3D view | computed |
| Equivalent PV area | area × effective irradiance ÷ unshaded horizontal irradiation | this card | computed |

- **Every number checkable.** Each figure opens its calculation, and each step names its tier and source. The reflectances and the incidence-angle coefficient change in place and the card recomputes at once; model inputs such as the window ratio link to their row under *Inputs & sources*.
- **The sun at that hour.** A cell of the month-by-hour map or a dot of the sun path moves the sun of the 3D view to that hour, so the shadows can be compared with the numbers.
- **Neighbours on the map.** All buildings within 150 m can be marked on the map and in the 3D view with what they block or reflect. A scatter ranks them by height, distance, elevation or the share of the view they fill, with the rank correlation of each; one neighbour opens its breakdown and the months and hours in which it blocks the sun.

The card is shown beside the energy model, which keeps its own fixed ground reflection.

## Method, step by step

The tab **Method & export** (Munich) or **Method** (Singapore) of any building describes every step with its assumptions and sources.

<details>
<summary>Method, step by step</summary>

| Step | Approach | Main sources |
|---|---|---|
| Geometry | OSM outline; height, roof and storeys from the Bavarian LoD2 model where it covers the outline; party walls from neighbouring buildings; reference area according to the GEG | OpenStreetMap, LoD2, GEG 2024 |
| Shading and sun | Ray casting against all buildings within 150 m; sky view factor from a horizon scan; facade irradiation after Hay and Davies | ERA5 |
| Reflection and PV (building panel) | One bounce of diffuse reflection from the ground, walls and roofs at reflectance 0.2 (EnergyPlus default); roofs split into gable, hip or truncated-hip planes; incidence-angle modifier after Martin and Ruiz (a_r 0.16); equivalent PV area against the unshaded horizontal irradiation. Shown beside the energy model, which keeps its fixed ground reflection | ERA5 |
| Weather | Hourly data 2010 to 2025; a typical meteorological year by a simplified Sandia method; the actual weather of the bill year for calibration | Open-Meteo (ERA5) |
| Construction | Age prior from the census age distribution of the building's 100 m cell; U-values, air tightness and retrofit shares by age class | Zensus 2022, IWU / TABULA |
| Thermal model | Hourly 5R1C model after ISO 13790; ventilation and use profiles of non-residential buildings after DIN V 18599 | ISO 13790, DIN V 18599 |
| Final energy | Seasonal efficiency for boilers and an hourly COP for heat pumps; primary energy, CO₂ and energy class according to the GEG | GEG 2024 |
| Calibration | Hierarchical prior from construction age to occupant behaviour; sequential Monte Carlo with adaptive tempering and pCN moves | Annual bills |
| Comparison with bills | Model results brought to the typical level of measured consumption and compared with the bills of similar buildings | Heizspiegel München 2018, Loga et al. (2019) |
</details>

<details>
<summary>Method in Singapore, step by step</summary>

| Step | Approach | Main sources |
|---|---|---|
| Geometry | OSM outline; storeys from the HDB records, else the OSM height or levels, else satellite heights; the gross floor area of the BCA listing where a building is listed | OpenStreetMap, HDB, GlobalBuildingAtlas, BCA |
| Type and age | HDB blocks by their completion year; other buildings by OSM tags, the URA land use and the BCA listing | HDB, URA Master Plan 2019, BCA |
| Weather | Hourly data 2010 to 2025, corrected to the Changi station and long-term solar means; a typical year | Open-Meteo (ERA5), MSS, Solargis |
| Thermal model | Hourly 5R1C model after ISO 13790 with the latent load of outdoor air and occupants, partly air-conditioned flats as two coupled zones, bedroom AC at night and, by the room temperature, on hot afternoons, and electricity for cooling, lighting, equipment and other uses | ISO 13790, ASHRAE, BCA, NEA, SUTD household survey |
| Air conditioning | Seasonal COP by system: split and VRF units, chilled water plants, district cooling; the plant efficiency of listed buildings | BCA, NEA |
| Calibration and checks | Commercial types calibrated on half of the BCA buildings and checked on the other half and another year; housing calibrated on EMA household electricity of 2018 to 2019, with the AC part NEA metered as a prior, and checked on 2022 to 2024; the island totals compared with EMA consumption by sector | BCA, EMA, NEA |
| CO₂ | Electricity times the grid emission factor of the year | EMA |
</details>

## Running locally

The map is a static site without a build step: serve the folder with any static web server, for example `python3 -m http.server 8000`, and open <http://127.0.0.1:8000/>. The repository is about 185 MB, mostly prepared geodata of the two cities; MapLibre GL JS, three.js and the base map load from the internet.

<details>
<summary>Repository structure</summary>

```
index.html    the page
css/          styles
js/           model, map, 3D view, exports and interface (ES modules)
agent/        MCP server and command line tool for LLM agents
data/         open data prepared for the map; city results in data/city/; Singapore in data/sg/
assets/       textures; the logo in assets/brand/; the images of this README in assets/readme/
LICENSE       licence terms
```
</details>

## Citation and licence

Please credit the work as "Open Energy Map, (c) 2026 Xia Chen" and keep the licence notice.

**BibTeX**

```bibtex
@software{chen2026openenergymap,
  author = {Chen, Xia},
  title  = {Open Energy Map},
  year   = {2026},
  url    = {https://github.com/chenxiachan/open-energy-map},
  note   = {Georg Nemetschek Institute Artificial Intelligence for the Built World, Technical University of Munich}
}
```

- **Code and model** (index.html, css/, js/, agent/): [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0).
- **Results, data prepared for this work and texts**: [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Third-party data keep their own licences.

Academic and personal use is free, with credit; use by educational institutions, public research organisations and government institutions counts as noncommercial. Commercial use, for example in a paid product, service or consulting work, needs a separate licence: x.c.chen@tum.de. © 2026 Xia Chen, [Georg Nemetschek Institute](https://www.mdsi.tum.de/gni/research-at-gni/), Technical University of Munich; the full terms are in [LICENSE](LICENSE).

## Contact

Feedback is welcome, in particular on buildings where the estimate is clearly off: open an [issue](https://github.com/chenxiachan/open-energy-map/issues) or write to x.c.chen@tum.de.

<br>

<p align="center">
  <a href="https://chenxiachan.github.io/open-energy-map/"><img src="assets/brand/logo.svg" width="44" alt="Open Energy Map"></a><br>
  <sub>Made by <a href="https://chenxiachan.github.io/">Xia Chen</a> at the <a href="https://www.mdsi.tum.de/gni/research-at-gni/">Georg Nemetschek Institute</a>, Technical University of Munich</sub>
</p>
