<p align="center"><a href="https://chenxiachan.github.io/open-energy-map/?lang=zh"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/banner-zh-dark.png">
  <img src="assets/readme/banner-zh-light.png" alt="Open Energy Map：可追溯到来源的建筑能耗。慕尼黑单位面积供暖需求（橙色）和新加坡单位面积制冷需求（蓝色）的真实 100 m 网格点阵">
</picture></a></p>

<p align="center">一个交互式网络地图，基于开放数据逐栋估算建筑能耗：<br>慕尼黑算供暖，新加坡算制冷和用电。<br>结果以区间而非单一数值给出，每一项输入都可以追溯到来源。</p>

<p align="center">
  <a href="https://chenxiachan.github.io/open-energy-map/?lang=zh"><img alt="打开地图" src="https://img.shields.io/badge/%E6%89%93%E5%BC%80%E5%9C%B0%E5%9B%BE_%E2%86%92-6b5ce7?style=for-the-badge" width="121"></a>
</p>

<p align="center"><a href="https://chenxiachan.github.io/open-energy-map/?lang=zh"><b>chenxiachan.github.io/open-energy-map</b></a><br>
在浏览器中运行，无需安装或注册，这里的链接直接打开中文界面。左上角可以切换城市。点击任意一栋楼，或从下面几栋开始：<br><b>慕尼黑</b>：<a href="https://chenxiachan.github.io/open-energy-map/?lang=zh#b=w34107320@48.150707,11.573651">Schellingstraße 51</a>（马克斯福施塔特的一栋多户住宅）或<a href="https://chenxiachan.github.io/open-energy-map/?lang=zh#b=w10053349@48.148842,11.567965">慕尼黑工业大学主楼</a><br><b>新加坡</b>：<a href="https://chenxiachan.github.io/open-energy-map/?city=sg&lang=zh#b=w764434028@1.302473,103.908659">马林百列 62 座组屋</a>（1975 年建成）或 <a href="https://chenxiachan.github.io/open-energy-map/?city=sg&lang=zh#b=w47345029@1.278429,103.848879">71 Robinson</a>（带实测能耗的办公楼）</p>

<p align="center">
  <a href="https://youtu.be/90e-aEyOkDE"><img alt="演示视频，1 分钟" src="https://img.shields.io/badge/%E6%BC%94%E7%A4%BA%E8%A7%86%E9%A2%91-1_%E5%88%86%E9%92%9F-e08a3c?style=flat-square&logo=youtube&logoColor=white"></a>
  <a href="#引用与许可"><img alt="许可：PolyForm Noncommercial 1.0.0 和 CC BY-NC 4.0" src="https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF-PolyForm_NC_%C2%B7_CC_BY--NC-59636e?style=flat-square"></a>
  <img alt="语言：英文、德文、中文" src="https://img.shields.io/badge/%E8%AF%AD%E8%A8%80-EN_%C2%B7_DE_%C2%B7_%E4%B8%AD%E6%96%87-59636e?style=flat-square">
</p>

<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

<p align="center">
  <a href="https://youtu.be/90e-aEyOkDE"><img src="assets/readme/video.jpg" width="760" alt="演示视频：Open Energy Map: Munich，从一栋楼到整座城市（1 分钟，YouTube）"></a><br>
  <sub>从一栋楼到整座城市 · YouTube 1 分钟，英文字幕</sub>
</p>

> [!NOTE]
> 本项目是研究原型，仍在开发中。结果为估算值，仅供参考，不能替代能源证书或现场评估。

## 一栋一栋地对齐开放数据

地图上的每一栋楼，都是几份为别的用途而做的开放数据交汇的地方：OpenStreetMap 志愿者画的轮廓、测绘部门的三维模型、人口普查网格、逐时气象记录、公共住房登记。Open Energy Map 一栋一栋地把它们对齐，再在每一栋楼上运行同一个能耗模型。结果可以在单栋、街区和全市三个尺度上看，每一项输入都能追溯到它来自的数据集、文献和页码。

项目经历了六次主要更新。每一次要么把更多数据纳入这种对齐，要么增加一种查看和检验对齐结果的方式。

<p align="center"><a href="https://chenxiachan.github.io/open-energy-map/?lang=zh"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/features-zh-dark.jpg">
  <img src="assets/readme/features-zh-light.jpg" alt="地图的四个画面：单栋建筑的三维模型和区间、带来源的输入参数表、全市单位面积供暖需求图层、三维街区漫游">
</picture></a></p>

| | 更新 | 对齐了什么 | 得到什么 |
|---|---|---|---|
| 1 | [慕尼黑，第一座城市](#update-1) | OpenStreetMap、巴伐利亚 LoD2、2022 年人口普查、ERA5、德国建筑类型学 | 205,491 栋供暖建筑的供暖需求、终端能源、CO₂ 和峰值负荷 |
| 2 | [每项输入都可追溯](#update-2) | 每项输入的来源等级、文献和页码；用户的账单 | P10–P90 区间、贝叶斯标定、最能缩小区间的数据、导出 |
| 3 | [街道尺度](#update-3) | Mapillary 照片、LoD2 建筑、DGM1 地形、DOP40 正射影像、单棵树木 | 拍到所选建筑的照片，以及在它所在街区里漫游 |
| 4 | [新加坡，制冷气候](#update-4) | OpenStreetMap、HDB、URA、BCA、GlobalBuildingAtlas、按樟宜站和 Solargis 订正的 ERA5 | 120,595 栋建筑的制冷需求和按用途分的用电 |
| 5 | [给 AI 智能体用](#update-5) | 同一个模型和它的来源，通过 MCP 提供 | 智能体可以带着来源引用的建筑能耗 |
| 6 | [日照、遮挡与光伏](#update-6)（最新） | 逐个立面对齐邻楼、气象、太阳几何和屋顶坡面 | 等效光伏面积、一次反射，每个数都有出处和算式 |

<a name="update-1"></a>
## 1. 慕尼黑，第一座城市

*2026 年 11 月。* OpenStreetMap 的轮廓和巴伐利亚 LoD2 建筑模型匹配，LoD2 覆盖到的地方由它给出高度、屋顶形状和层数；共用墙来自相接的邻楼。建筑所在的 100 m 普查网格给出建成年代和供暖能源的先验，年代类别从德国住宅类型学取 U 值和气密性，再用 ERA5 气象运行 ISO 13790 的逐时 5R1C 模型。

| 数据 | 提供方 | 用途 | 许可 |
|---|---|---|---|
| [建筑轮廓、标签和地址](https://www.openstreetmap.org/copyright) | © OpenStreetMap 贡献者，2026-11-21 快照 | 轮廓、用途、地址搜索 | ODbL 1.0 |
| [LoD2 建筑模型](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2) | 巴伐利亚测绘局（Bayerische Vermessungsverwaltung） | 高度、屋顶、层数、建筑编号 | CC BY 4.0 |
| [2022 年人口普查 100 m 网格](https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Zensus2022/_inhalt.html) | 德国联邦和各州统计局 | 建成年代、供暖能源、住宅面积 | dl-de/by-2-0 |
| [逐时气象](https://open-meteo.com/en/docs/historical-weather-api) | Open-Meteo，哥白尼气候变化服务的 ERA5 和 ERA5-Land，2010–2025 年 | 典型气象年（取自 2010–2024 年），以及账单年份的实际气象 | CC BY 4.0 |
| [德国住宅建筑类型学](https://www.iwu.de/fileadmin/publikationen/gebaeudebestand/episcope/2015_IWU_LogaEtAl_Deutsche-Wohngeb%C3%A4udetypologie.pdf) | IWU，TABULA / EPISCOPE（2015） | 按年代类别的 U 值和改造比例 | 引用 |
| 使用剖面、参考面积、终端能源 | DIN V 18599-10、[GEG 2024](https://www.gesetze-im-internet.de/geg/) | 非住宅建筑的使用时间表、GEG 参考面积、一次能源和 CO₂ | 引用 |

结果和 [Heizspiegel München 2018](https://web.archive.org/web/20240416131550/https://www.heizspiegel.de/fileadmin/hs/khsp/muenchen/Heizspiegel_Muenchen_2018_Abrechnungsjahr_2016_web.pdf#page=4) 的账单、公共建筑的能耗证书做了对比。

- **单栋建模。** 点任意一栋楼或搜索地址：供暖需求、终端能源、CO₂ 和峰值负荷，都给出 P10–P90 区间。
- **热平衡。** 按构件给出热损失和得热，也显示在三维立面上，太阳可调到一年中任意时刻。
- **全市图层。** 205,491 栋供暖建筑汇总到人口普查 100 m 网格的 27,287 个格子，包括地方供热规划用的热需求密度。任何颜色都不对应单一地址。

<a name="update-2"></a>
## 2. 每项输入都可追溯

*2026 年 11 月。* 每项输入都标注来源等级（实测、已发表表格、标定、假设、用户输入），并注明来自哪份文献、哪一页，链接直接打开到那一页。输入按各自的区间抽样，所以每个结果都是 P10–P90 区间；页面说明区间来自哪些输入，以及补充哪项数据最能缩小它。每个结果都能展开成算式，一直点到产生它的输入和系数。

| 信息 | 来源 | 用途 |
|---|---|---|
| 每项输入背后的表格、标准和研究 | 带文献和页码列在 [data/archetypes_sources.md](data/archetypes_sources.md)（慕尼黑）和 [data/archetypes_sg_sources.md](data/archetypes_sg_sources.md)（新加坡），也列在起始页底部 | 每项输入的来源等级和区间 |
| 年度账单 | 用户在页面上输入，不离开浏览器 | 贝叶斯标定：带自适应回火和 pCN 步的序贯蒙特卡洛 |

- **账单标定与改造。** 账单缩小一栋楼的区间。改造措施（慕尼黑是保温、换窗和热泵）在同一个模型、同一批抽样上比较。
- **导出（慕尼黑）。** EnergyPlus（IDF、EPW）和 [CityGML Energy ADE 3.0](https://github.com/tudelft3d/Energy_ADE)，带每项输入的区间和来源等级。

<a name="update-3"></a>
## 3. 街道尺度

*2026 年 11 月。* 60 m 内的街景照片按镜头射线挑选：射线先打到所选建筑、没被邻楼挡住的排在前面。第一人称漫游走过建筑周围的街道。慕尼黑的漫游用 LoD2 建筑、DGM1 地形、DOP40 正射影像和单棵树木搭建；新加坡用能耗模型同样高度的轮廓和 OpenStreetMap 里标注的树。

| 数据 | 提供方 | 用途 | 许可 |
|---|---|---|---|
| [街景照片](https://www.mapillary.com/) | Mapillary 贡献者，运行时加载 | 所选建筑的照片 | CC BY-SA 4.0 |
| [DGM1 地形](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1) | 巴伐利亚测绘局 | 漫游的地面（慕尼黑） | CC BY 4.0 |
| [DOP40 正射影像](https://geodaten.bayern.de/opengeodata/) | 巴伐利亚测绘局 | 漫游的地面贴图（慕尼黑） | CC BY 4.0 |
| [单棵树木](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=einzelbaeume) | 巴伐利亚测绘局 | 漫游里的树（慕尼黑） | CC BY 4.0 |
| [材质贴图](https://ambientcg.com/) | ambientCG | 漫游的材质 | CC0 1.0 |
| [底图](https://openfreemap.org/) | OpenFreeMap，运行时加载 | 地图 | © OpenMapTiles，© OpenStreetMap 贡献者 |

<a name="update-4"></a>
## 4. 新加坡，制冷气候

*2026 年 11 月。* 新加坡是第二座城市，也是第一座湿热气候的城市。OpenStreetMap 轮廓和 HDB 物业记录、URA 2019 总体规划用地和卫星建筑高度相连；BCA 名单里的商业楼带来它们的总楼面面积、空调系统和冷站效率。热模型加上制冷需要的部分：湿空气的潜热负荷、夜间卧室开空调并在闷热下午开一部分的住宅，以及按用途分的用电和各类空调系统的效率。

| 数据 | 提供方 | 用途 | 许可 |
|---|---|---|---|
| [建筑轮廓、标签和地址](https://download.geofabrik.de/asia/malaysia-singapore-brunei.html) | © OpenStreetMap 贡献者，Geofabrik 2026-11-24 提取 | 轮廓、用途、地址搜索 | ODbL 1.0 |
| [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) | 建屋发展局（HDB），经 data.gov.sg | 层数、竣工年份、各户型户数 | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [HDB Existing Building](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) | HDB，经 data.gov.sg | 把组屋记录连到轮廓 | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [URA Master Plan 2019 Land Use](https://data.gov.sg/datasets/d_90d86daa5bfaa371668b84fa5f01424f/view) | 市区重建局（URA），经 data.gov.sg | 其他建筑的类型 | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [规划区](https://data.gov.sg/datasets/d_4765db0e87b9c86336792efe8a1f7a66/view)和[规划小区](https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view) | URA，经 data.gov.sg | 全岛边界和检验用的分区 | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| BCA 建筑能耗名单 [2017–18](https://data.gov.sg/datasets/d_16e7a5921aef24f610f808b16d1480ce/view)、[2019](https://data.gov.sg/datasets/d_58ef51877ac0e3018292f6de814af5f7/view)、[2020](https://data.gov.sg/datasets/d_e86d8a219d0936dbb321ade068a381da/view) | 建设局（BCA），经 data.gov.sg | 总楼面面积、空调系统和冷站效率；在模型旁显示的实测能耗 | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [BCA Green Mark 建筑](https://data.gov.sg/datasets/d_da116ef216e3fb501846e1c9faf7e683/view) | BCA，经 data.gov.sg | 把名单里的楼连到轮廓 | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [建筑高度，GlobalBuildingAtlas LoD1](https://github.com/zhu-xlab/GlobalBuildingAtlas) | Zhu 等（2025） | HDB 和 OpenStreetMap 都没有高度时 | CC BY-NC 4.0 |
| 2020 年人口普查，按住宅类型的[人口](https://data.gov.sg/datasets/d_7f243956483d5901f237e6f87b096636/view)和[住户](https://data.gov.sg/datasets/d_388f9c61f437a588b47b008a012d13fa/view) | 统计局（SingStat），经 data.gov.sg | 私宅面积、住房存量 | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [公众假期](https://data.gov.sg/datasets/d_8ef23381f9417e4d4254ee8b4dcdb176/view) | 人力部（MOM），经 data.gov.sg | 使用时间表 | [SODL 1.0](https://data.gov.sg/open-data-licence) |
| [逐时气象](https://open-meteo.com/en/docs/historical-weather-api) | Open-Meteo，ERA5 和 ERA5-Land，2010–2025 年；干球温度按新加坡气象局（MSS）樟宜站逐月气候订正；DHI 和 DNI 按 Erbs 等（1982）从 GHI 拆出，再对齐 [Global Solar Atlas](https://globalsolaratlas.info/) 的 Solargis 长期均值 | 典型气象年和各年实际气象 | CC BY 4.0（ERA5） |

用于标定和检验、不在本仓库中的数据：

| 数据 | 提供方 | 用途 |
|---|---|---|
| [建筑能耗数据 2022–2025](https://go.gov.sg/bca-bebr-data) | BCA | 商业类型的标定，在留出的楼和年份上检验 |
| [新加坡能源统计](https://www.ema.gov.sg/resources/singapore-energy-statistics/chapter3) | 能源市场管理局（EMA） | 按规划区的住户用电（2018–2019 年标定，2022–2024 年检验）、按部门的全岛总量 |
| 2017 年住户能耗研究（NEA 2018 年 5 月 5 日新闻稿） | 国家环境局（NEA） | 空调占住户用电的比例（24%），作为先验 |

- **单栋建模。** 制冷需求（显热和潜热）、按用途分的用电、CO₂ 和制冷峰值负荷，都给出 P10–P90 区间；BCA 名单里的楼在估算旁显示公布的实测能耗。
- **账单标定与改造。** 整栋楼、一户或一栋楼全部住户的电费账单缩小区间；高效空调、隔热玻璃、遮阳、屋顶隔热、LED 和 25 °C 设定温度在同一模型上比较。
- **全岛图层。** 120,595 栋建筑汇总到国家坐标系（SVY21）的 100 m 格，包括区域供冷用的冷需求密度。

<a name="update-5"></a>
## 5. 给 AI 智能体用

*2026 年 11 月。*

<p align="center"><img src="assets/readme/mcp-demo.gif" width="880" alt="Claude Code 通过 MCP 向 Open Energy Map 查询 Schellingstraße 51，回答里给出区间、主要不确定来源和改造假设"></p>
<p align="center"><sub>一次真实的 Claude Code 会话的回放（<a href="assets/readme/mcp-demo.mp4">MP4</a>）。提问、工具调用和回答都是原样，工具返回的 JSON 做了摘要，路径做了缩短。</sub></p>

MCP 服务以 JSON 返回一栋楼的模型：每个结果都有区间，每项输入都有来源等级和出处。它和地图用同一套模块和数据，只需要 Node.js 18 或更高版本，在你的电脑上离线运行（stdio），所以任何能运行本地 MCP 服务的客户端都能用。先克隆仓库：

```bash
git clone https://github.com/chenxiachan/open-energy-map.git && cd open-energy-map
```

**Claude Code**

```bash
claude mcp add open-energy-map -- node agent/oem.mjs mcp
```

这样只对当前文件夹生效；加上 `--scope user` 并写 `agent/oem.mjs` 的绝对路径，就能在任何目录使用。一个服务同时覆盖两座城市：工具带 `city` 参数，问的是新加坡的地址、邮编或坐标时会自动选新加坡。

**Claude Desktop、Cursor、Windsurf、Gemini CLI** 和大多数客户端，在各自的 MCP 配置文件的 `mcpServers` 下加同样一项：

```json
{
  "mcpServers": {
    "open-energy-map": { "command": "node", "args": ["/path/to/open-energy-map/agent/oem.mjs", "mcp"] }
  }
}
```

<details>
<summary>VS Code（Copilot 智能体模式）、OpenAI Codex CLI</summary>

VS Code，写在 `.vscode/mcp.json`：

```json
{
  "servers": {
    "open-energy-map": { "type": "stdio", "command": "node", "args": ["/path/to/open-energy-map/agent/oem.mjs", "mcp"] }
  }
}
```

Codex CLI，写在 `~/.codex/config.toml`：

```toml
[mcp_servers.open-energy-map]
command = "node"
args = ["/path/to/open-energy-map/agent/oem.mjs", "mcp"]
```

文件名和键名按各客户端 2026 年 11 月的文档；如有变化，以客户端文档为准。只能连接远程（HTTP）服务的网页聊天应用暂时用不了。
</details>

然后直接问，比如："慕尼黑 Schellingstraße 51 一年要多少供暖能耗？这个数有多可靠？"或"新加坡后港 10 道 512 座组屋的空调一年用多少电？"智能体会给出区间、主要影响因素及其来源等级，以及这栋楼在地图上的链接。告诉它你知道的情况（换了窗、装了热泵），它会把这些作为用户填写再算一次。

> [!TIP]
> **要指定某一栋楼，给编号比给地址准。** 一个地址可能对应几栋楼（比如学校和它的体育馆），慕尼黑周边几个镇也有同名的街道和门牌；这时工具会返回候选，不会替你猜。两个编号都能唯一确定一栋楼：[**OSM 编号**](https://www.openstreetmap.org/way/34107320)（`w34107320`，在地图地址栏的 `#b=w34107320@…` 里，也在 *OSM ↗* 链接背后）和 [**LoD2 编号**](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2)（`DEBY_LOD2_4958835`，巴伐利亚 LoD2 CityGML 里的 `gml:id`，鼠标悬停 *LoD2 ↗* 或在"参数与来源"页签的几何卡片里可以看到）。

<details>
<summary>工具和命令行</summary>

- `find_building`：查地址和楼名，返回 OSM 编号、邮编和地图链接。
- `building_energy`：按 OSM 编号、LoD2 编号、坐标或地址返回一栋楼的模型。

```bash
node agent/oem.mjs building --id w34107320
node agent/oem.mjs building --lod2 DEBY_LOD2_4958835 --assume refurbished.windows=yes --assume system=hp_air
node agent/oem.mjs energy-ade --address "Schellingstraße 51, München" --out schellingstr51.gml
node agent/oem.mjs building --city sg --address "blk 512 hougang ave 10"
```

选项、编号和返回字段见 [agent/README.md](agent/README.md)（英文）。
</details>

<a name="update-6"></a>
## 6. 日照、遮挡与光伏

*2026 年 12 月，最新。* 最新的一次更新，逐个立面、逐个屋顶坡面地把每栋楼和它的邻楼、气象、太阳轨迹对齐。实景照片下面的一张卡片，对每个立面给出：太阳轨迹叠加周边建筑轮廓，按直射照到立面的比例着色；窗面年辐照从哪来；地面、周边墙面和屋顶的一次反射；光伏有效辐照的逐月逐时分布；以及窗、外墙和屋顶的等效光伏面积，坡屋顶按 3D 视图画出的坡面拆分。

| 输入 | 取值或方法 | 来源 | 等级 |
|---|---|---|---|
| 气象和邻楼 | 同更新 1 和 4 | 见上 | 数据 |
| 太阳位置 | 用傅里叶级数算赤纬和均时差 | Spencer（1971） | 方法 |
| 天空散射 | 环日部分随直射一起遮挡，其余按各向同性 | [Hay 和 Davies（1980）](https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.irradiance.haydavies.html) | 文献 |
| 地面、墙面、屋顶反射率 | 各 0.2，漫反射；可在卡片上改 | [EnergyPlus](https://bigladdersoftware.com/epx/docs/) 中 Site:GroundReflectance 和 ShadingProperty:Reflectance 的默认值 | 默认值 |
| 入射角修正 | a_r = 0.16；可在卡片上改 | [Martin 和 Ruiz（2001）](https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.iam.martin_ruiz.html)，pvlib 的默认值 | 文献 |
| 屋顶坡面 | 双坡、四坡或截顶坡屋面，取自 LoD2 或 OpenStreetMap 的屋顶 | 3D 视图的规则 | 计算 |
| 等效光伏面积 | 面积 × 光伏有效辐照 ÷ 水平面无遮挡辐照 | 本卡片 | 计算 |

- **每个数都能检验。** 每个数都能展开成算式，每一步都标出等级和出处。反射率和入射角系数可以就地修改，卡片立即重算；窗墙比这类模型输入链接到 **参数与来源** 里对应的行。
- **那一刻的太阳。** 点逐月逐时图的一个格子或太阳轨迹上的一个点，3D 视图的太阳就调到那个时刻，阴影可以和数字对照。
- **邻楼标在地图上。** 150 m 内的全部建筑都可以按挡掉或反射的量标在地图和 3D 视图上。散点图按高度、距离、视高度角或占视野比例给邻楼排序，并给出每种量的秩相关；点开一栋邻楼，可以看它的分解，以及它在哪些月份、哪些时刻挡住阳光。

卡片和能耗模型并列显示，能耗模型仍用自己固定的地面反射。

## 方法，逐步说明

任意一栋建筑的 **方法与导出**（慕尼黑）或 **方法**（新加坡）页逐条说明每一步的假设和来源。

<details>
<summary>方法，逐步说明</summary>

| 步骤 | 做法 | 主要来源 |
|---|---|---|
| 几何 | OSM 轮廓；LoD2 覆盖轮廓时，高度、屋顶和层数取自巴伐利亚 LoD2 模型；由相邻建筑识别共用墙；参考面积按 GEG 计算 | OpenStreetMap、LoD2、GEG 2024 |
| 遮挡与日照 | 对 150 m 内所有建筑做光线追踪；由地平线扫描得到天空可视因子；立面辐照按 Hay 和 Davies 模型计算 | ERA5 |
| 反射与光伏（建筑面板） | 地面、墙面和屋顶的一次漫反射，反射率 0.2（EnergyPlus 默认值）；屋顶拆成双坡、四坡或截顶坡面；入射角修正按 Martin 和 Ruiz（a_r 0.16）；等效光伏面积以水平面无遮挡辐照为基准。和能耗模型并列显示，能耗模型仍用固定的地面反射 | ERA5 |
| 气象 | 2010 至 2025 年逐时数据；用简化的 Sandia 方法生成典型气象年；标定时使用账单年份的实际气象 | Open-Meteo（ERA5） |
| 构造 | 建成年代先验取自建筑所在 100 m 网格的 Zensus 2022 年代分布；构件 U 值、气密性和改造比例按年代分级 | Zensus 2022、IWU / TABULA |
| 热模型 | 按 ISO 13790 的逐时 5R1C 模型；非住宅的通风和使用时段按 DIN V 18599 | ISO 13790、DIN V 18599 |
| 终端能源 | 锅炉用季节效率，热泵用逐时 COP；一次能源、CO₂ 因子和能效等级按 GEG | GEG 2024 |
| 标定 | 从建成年代到使用行为的分层先验；序贯蒙特卡洛，自适应退火和 pCN 移动 | 年度账单 |
| 与账单对比 | 将模型结果换算到实测能耗的典型水平，再与同类建筑的账单比较 | Heizspiegel München 2018、Loga 等（2019） |
</details>

<details>
<summary>新加坡的方法，逐步说明</summary>

| 步骤 | 做法 | 主要来源 |
|---|---|---|
| 几何 | OSM 轮廓；层数取 HDB 资料，其次 OSM 的高度或层数，再次卫星估计的楼高；名单内的楼用 BCA 的总楼面面积 | OpenStreetMap、HDB、GlobalBuildingAtlas、BCA |
| 类型与年代 | 组屋按建成年份；其他楼按 OSM 标签、URA 用地和 BCA 名单 | HDB、URA 2019 总体规划、BCA |
| 气象 | 2010 至 2025 年逐时数据，按樟宜站和长期太阳辐射均值订正；典型气象年 | Open-Meteo（ERA5）、新加坡气象局、Solargis |
| 热模型 | 按 ISO 13790 的逐时 5R1C 模型，加室外空气和人员的潜热负荷；部分开空调的住宅分成两个耦合的区；住宅夜间开卧室空调，白天按室温开一部分；制冷、照明、设备和其他用电分开计 | ISO 13790、ASHRAE、BCA、NEA、SUTD 住户调查 |
| 空调系统 | 按系统取季节 COP：分体机和多联机、冷水机组、区域供冷；名单内的楼用它自己的冷站效率 | BCA、NEA |
| 标定与检验 | 商业楼用一半 BCA 楼标定，在另一半楼和另一年上检验；住宅用 EMA 2018 至 2019 年的住户用电标定（以 NEA 实测的空调用电占比为先验），在 2022 至 2024 年上检验；全岛总量和 EMA 的分部门用电对照 | BCA、EMA、NEA |
| CO₂ | 用电乘以当年的电网排放系数 | EMA |
</details>

## 本地运行

地图是静态网站，没有构建步骤：用任意静态网页服务器打开这个文件夹即可，例如 `python3 -m http.server 8000`，然后访问 <http://127.0.0.1:8000/>。仓库约 185 MB，大部分是两座城市整理好的地理数据；MapLibre GL JS、three.js 和底图从网上加载。

<details>
<summary>目录结构</summary>

```
index.html    页面
css/          样式
js/           模型、地图、三维视图和界面（ES 模块）
agent/        给 LLM 智能体用的命令行工具和 MCP 服务
data/         为地图预处理的开放数据；全市结果在 data/city/；新加坡在 data/sg/
assets/       材质贴图；logo 在 assets/brand/；本 README 的图片在 assets/readme/
LICENSE       许可条款
```
</details>

## 引用与许可

请以 "Open Energy Map, (c) 2026 Xia Chen" 注明出处，并保留许可声明。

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

- **代码和模型**（index.html、css/、js/、agent/）：[PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0)。
- **计算结果、为本项目整理的数据和文字**：[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans)。第三方数据按各自的许可。

学术和个人使用免费，须注明出处；教育机构、公共研究机构和政府机构的使用视为非商业用途。商业用途（例如收费的产品、服务或咨询项目）需要另行授权：x.c.chen@tum.de。© 2026 Xia Chen，慕尼黑工业大学 [Georg Nemetschek Institute](https://www.mdsi.tum.de/gni/research-at-gni/)；许可全文（英文）见 [LICENSE](LICENSE)。

## 联系

欢迎反馈，尤其是估算结果明显偏离的建筑。请提交 [issue](https://github.com/chenxiachan/open-energy-map/issues)，或发邮件至 x.c.chen@tum.de。

<br>

<p align="center">
  <a href="https://chenxiachan.github.io/open-energy-map/?lang=zh"><img src="assets/brand/logo.svg" width="44" alt="Open Energy Map"></a><br>
  <sub>由 <a href="https://chenxiachan.github.io/">Xia Chen</a> 在慕尼黑工业大学 <a href="https://www.mdsi.tum.de/gni/research-at-gni/">Georg Nemetschek Institute</a> 制作</sub>
</p>
