import * as THREE from "three";
import { geoCentroid, geoEquirectangular, geoPath } from "d3-geo";
import { feature as topojsonFeature, merge as topojsonMerge } from "topojson-client";

const EARTH_RADIUS = 5;
const INITIAL_DISTANCE = 17.5;
const MIN_DISTANCE = 6.45;
const MAX_DISTANCE = 29;
const PARTICLE_SCALE = innerWidth < 720 ? 0.58 : 1;
const WORLD_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json";
const PHOTON_URL = "https://photon.komoot.io/api/";
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const WEATHER_REFRESH_MS = 10 * 60 * 1000;
const CAPITAL_WEATHER_CACHE_KEY = "stellar.capital-weather.v1";
const CAPITALS = window.CAPITAL_DATA?.capitals ?? [];
const CITY_INDEX_URL = "./city-index.js?v=20260923-1";
const CITY_TYPE_LABELS = ["首都", "行政中心", "州/省辖市", "县级中心", "区级中心", "城区/片区", "城市", "城镇"];

const canvas = document.querySelector("#scene");
const labelLayer = document.querySelector("#labelLayer");
const distanceValue = document.querySelector("#distanceValue");
const distanceBar = document.querySelector("#distanceBar");
const gestureGlyph = document.querySelector("#gestureGlyph");
const gestureLabel = document.querySelector("#gestureLabel");
const gestureHint = document.querySelector("#gestureHint");
const yawValue = document.querySelector("#yawValue");
const pitchValue = document.querySelector("#pitchValue");
const systemStatus = document.querySelector("#systemStatus");
const systemStatusText = document.querySelector("#systemStatusText");
const welcome = document.querySelector("#welcome");
const startButton = document.querySelector("#startButton");
const mouseButton = document.querySelector("#mouseButton");
const dataState = document.querySelector("#dataState");
const dataStateText = document.querySelector("#dataStateText");
const toast = document.querySelector("#toast");
const cameraPreview = document.querySelector("#cameraPreview");
const inputVideo = document.querySelector("#inputVideo");
const mediaOverlay = document.querySelector("#mediaOverlay");
const mediaContext = mediaOverlay.getContext("2d");
const searchPanel = document.querySelector("#searchPanel");
const placeSearch = document.querySelector("#placeSearch");
const countryFilter = document.querySelector("#countryFilter");
const searchResults = document.querySelector("#searchResults");
const clearSearch = document.querySelector("#clearSearch");
const locationWeather = document.querySelector("#locationWeather");
const closeLocationWeather = document.querySelector("#closeLocationWeather");
const weatherCountry = document.querySelector("#weatherCountry");
const weatherPlace = document.querySelector("#weatherPlace");
const weatherUpdated = document.querySelector("#weatherUpdated");
const weatherNowIcon = document.querySelector("#weatherNowIcon");
const weatherNowTemp = document.querySelector("#weatherNowTemp");
const weatherNowLabel = document.querySelector("#weatherNowLabel");
const weatherNowFeels = document.querySelector("#weatherNowFeels");
const weatherHumidity = document.querySelector("#weatherHumidity");
const weatherWind = document.querySelector("#weatherWind");
const forecastDays = document.querySelector("#forecastDays");
const seasonBadge = document.querySelector("#seasonBadge");
const seasonIcon = document.querySelector("#seasonIcon");
const seasonRegion = document.querySelector("#seasonRegion");
const seasonLabel = document.querySelector("#seasonLabel");

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x02050c, 0.0065);
const camera = new THREE.PerspectiveCamera(47, innerWidth / innerHeight, 0.08, 180);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;

const clock = new THREE.Clock();
const globeRoot = new THREE.Group();
const starFieldRoot = new THREE.Group();
const ringRoot = new THREE.Group();
scene.add(starFieldRoot, globeRoot, ringRoot);

const orbit = {
  yaw: 0.58,
  pitch: 0.16,
  distance: INITIAL_DISTANCE,
  targetYaw: 0.58,
  targetPitch: 0.16,
  targetDistance: INITIAL_DISTANCE,
  lastInteraction: 0,
};

const gestureState = {
  available: false,
  detected: false,
  lastResult: 0,
  gesture: "idle",
  inward: 0,
  outward: 0,
  lastPalmAngle: null,
  baselinePalm: null,
  calibration: [],
  awayVelocity: 0,
  fistHold: 0,
  targetPitch: 0.16,
  gestureHistory: [],
  lastHandCenter: null,
  spreadValue: 0,
  zoomVelocity: 0,
  palmScaleSmoothed: null,
  approachFrames: 0,
  awayFrames: 0,
  fistReferenceScale: null,
  nonFistFrames: 0,
};

const runtime = {
  worldReady: false,
  handsStarted: false,
  globePoints: null,
  countryLines: null,
  capitalPoints: null,
  labelReveal: 0,
  capitalReveal: 0,
  countries: [],
  countryLabels: [],
  capitals: [],
  capitalsByIso: new Map(),
  weatherByIso: new Map(),
  weatherLoading: false,
  weatherUpdatedAt: null,
  weatherTimer: null,
  handsInstance: null,
  cameraFeed: null,
  modelReady: false,
  firstHandResult: false,
  handsErrorShown: false,
  labels: [],
  cityLabels: [],
  cityIndexReady: false,
  cityIndexLoading: false,
  activeCities: [],
  cityTileKey: "",
  cityWeatherById: new Map(),
  cityWeatherLoading: false,
  cityWeatherRequestKey: "",
  seasonKey: "",
  lastSeasonUpdate: 0,
  closeQuality: null,
  lastLabelUpdate: 0,
  searchTimer: null,
  searchController: null,
  searchRequestId: 0,
  searchItems: [],
  searchActiveIndex: -1,
  searchMarker: null,
  searchFocusUntil: 0,
  locationLocked: false,
  selectedLocation: null,
  locationWeatherController: null,
  locationWeatherTimer: null,
};
const COUNTRY_NAMES_ZH = {
  Afghanistan: "阿富汗", Albania: "阿尔巴尼亚", Algeria: "阿尔及利亚", Argentina: "阿根廷",
  Armenia: "亚美尼亚", Australia: "澳大利亚", Austria: "奥地利", Azerbaijan: "阿塞拜疆",
  Bangladesh: "孟加拉国", Belarus: "白俄罗斯", Belgium: "比利时", Bolivia: "玻利维亚",
  Brazil: "巴西", Bulgaria: "保加利亚", Cambodia: "柬埔寨", Cameroon: "喀麦隆",
  Canada: "加拿大", Chad: "乍得", Chile: "智利", China: "中国", Colombia: "哥伦比亚",
  Croatia: "克罗地亚", Cuba: "古巴", Czechia: "捷克", "Czech Republic": "捷克",
  Denmark: "丹麦", Ecuador: "厄瓜多尔", Egypt: "埃及", Estonia: "爱沙尼亚",
  Ethiopia: "埃塞俄比亚", Finland: "芬兰", France: "法国", Georgia: "格鲁吉亚",
  Germany: "德国", Ghana: "加纳", Greece: "希腊", Greenland: "格陵兰",
  Hungary: "匈牙利", Iceland: "冰岛", India: "印度", Indonesia: "印度尼西亚",
  Iran: "伊朗", Iraq: "伊拉克", Ireland: "爱尔兰", Israel: "以色列", Italy: "意大利",
  Japan: "日本", Jordan: "约旦", Kazakhstan: "哈萨克斯坦", Kenya: "肯尼亚",
  Kuwait: "科威特", Kyrgyzstan: "吉尔吉斯斯坦", Laos: "老挝", Latvia: "拉脱维亚",
  Libya: "利比亚", Lithuania: "立陶宛", Madagascar: "马达加斯加", Malaysia: "马来西亚",
  Mexico: "墨西哥", Mongolia: "蒙古", Morocco: "摩洛哥", Mozambique: "莫桑比克",
  Myanmar: "缅甸", Namibia: "纳米比亚", Nepal: "尼泊尔", Netherlands: "荷兰",
  "New Zealand": "新西兰", Nigeria: "尼日利亚", "North Korea": "朝鲜", Norway: "挪威",
  Oman: "阿曼", Pakistan: "巴基斯坦", Panama: "巴拿马", Paraguay: "巴拉圭",
  Peru: "秘鲁", Philippines: "菲律宾", Poland: "波兰", Portugal: "葡萄牙",
  Qatar: "卡塔尔", Romania: "罗马尼亚", Russia: "俄罗斯", "Saudi Arabia": "沙特阿拉伯",
  Senegal: "塞内加尔", Serbia: "塞尔维亚", Singapore: "新加坡", Slovakia: "斯洛伐克",
  Somalia: "索马里", "South Africa": "南非", "South Korea": "韩国", Spain: "西班牙",
  "Sri Lanka": "斯里兰卡", Sudan: "苏丹", Sweden: "瑞典", Switzerland: "瑞士",
  Syria: "叙利亚", Taiwan: "中国台湾", Tajikistan: "塔吉克斯坦", Tanzania: "坦桑尼亚",
  Thailand: "泰国", Tunisia: "突尼斯", Turkey: "土耳其", Turkmenistan: "土库曼斯坦",
  Ukraine: "乌克兰", "United Arab Emirates": "阿联酋", "United Kingdom": "英国",
  "United States of America": "美国", "United States": "美国", Uruguay: "乌拉圭",
  Uzbekistan: "乌兹别克斯坦", Venezuela: "委内瑞拉", Vietnam: "越南", Yemen: "也门",
  Zambia: "赞比亚", Zimbabwe: "津巴布韦",
};

init();

function init() {
  applyInitialViewFromUrl();
  createStars();
  createRings();
  createEarthBase();
  createLabelPool(40);
  createCityLabelPool(64);
  createSearchMarker();
  populateCountrySelect();
  bindSearch();
  updateSeasonBadge(true);
  bindControls();
  bindUi();
  animate();

  if (window.Hands && window.Camera) gestureState.available = true;
  const pollMediaPipe = window.setInterval(() => {
    if (window.Hands && window.Camera) {
      gestureState.available = true;
      window.clearInterval(pollMediaPipe);
    }
  }, 250);

  loadWorldData();
}

function applyInitialViewFromUrl() {
  const params = new URLSearchParams(location.search);
  const requestedDistance = Number(params.get("distance"));
  if (Number.isFinite(requestedDistance) && requestedDistance > 0) {
    orbit.distance = THREE.MathUtils.clamp(requestedDistance, MIN_DISTANCE, MAX_DISTANCE);
    orbit.targetDistance = orbit.distance;
  }
  if (params.get("welcome") === "0") {
    welcome.classList.add("is-hidden");
  }
  const initialSearch = params.get("search");
  if (initialSearch) {
    window.setTimeout(async () => {
      placeSearch.value = initialSearch;
      clearSearch.classList.add("is-visible");
      await searchPlaces(initialSearch);
      if (runtime.searchItems[0]) selectSearchPlace(runtime.searchItems[0]);
    }, 900);
  }
}

function createCityData() {
  return [
    ["北京", "Beijing", 39.9042, 116.4074], ["上海", "Shanghai", 31.2304, 121.4737],
    ["香港", "Hong Kong", 22.3193, 114.1694], ["东京", "Tokyo", 35.6762, 139.6503],
    ["首尔", "Seoul", 37.5665, 126.9780], ["新加坡", "Singapore", 1.3521, 103.8198],
    ["曼谷", "Bangkok", 13.7563, 100.5018], ["新德里", "New Delhi", 28.6139, 77.2090],
    ["孟买", "Mumbai", 19.0760, 72.8777], ["迪拜", "Dubai", 25.2048, 55.2708],
    ["伊斯坦布尔", "Istanbul", 41.0082, 28.9784], ["莫斯科", "Moscow", 55.7558, 37.6173],
    ["伦敦", "London", 51.5074, -0.1278], ["巴黎", "Paris", 48.8566, 2.3522],
    ["柏林", "Berlin", 52.5200, 13.4050], ["罗马", "Rome", 41.9028, 12.4964],
    ["马德里", "Madrid", 40.4168, -3.7038], ["开罗", "Cairo", 30.0444, 31.2357],
    ["内罗毕", "Nairobi", -1.2921, 36.8219], ["开普敦", "Cape Town", -33.9249, 18.4241],
    ["拉各斯", "Lagos", 6.5244, 3.3792], ["纽约", "New York", 40.7128, -74.0060],
    ["洛杉矶", "Los Angeles", 34.0522, -118.2437], ["多伦多", "Toronto", 43.6532, -79.3832],
    ["墨西哥城", "Mexico City", 19.4326, -99.1332], ["圣保罗", "Sao Paulo", -23.5505, -46.6333],
    ["布宜诺斯艾利斯", "Buenos Aires", -34.6037, -58.3816], ["利马", "Lima", -12.0464, -77.0428],
    ["圣地亚哥", "Santiago", -33.4489, -70.6693], ["悉尼", "Sydney", -33.8688, 151.2093],
    ["墨尔本", "Melbourne", -37.8136, 144.9631], ["奥克兰", "Auckland", -36.8509, 174.7645],
  ].map(([name, en, lat, lon]) => ({ name, en, lat, lon, vector: latLonToVector(lat, lon, EARTH_RADIUS * 1.018) }));
}

function bindUi() {
  startButton.addEventListener("click", enableHands);
  mouseButton.addEventListener("click", () => {
    welcome.classList.add("is-hidden");
    orbit.lastInteraction = performance.now();
  });
}

async function enableHands() {
  if (!window.isSecureContext) {
    showToast("手势识别需要 HTTPS。请使用公开发布的网站地址，或通过 localhost 打开。");
    setSystemStatus("error", "当前页面不是安全环境");
    return;
  }

  if (!window.Hands || !window.Camera) {
    showToast("MediaPipe 尚未加载完成，请检查网络或广告拦截设置后重试。");
    setSystemStatus("error", "MediaPipe 加载失败");
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("当前浏览器不支持摄像头访问，请使用最新版 Chrome、Edge 或 Safari。");
    setSystemStatus("error", "浏览器不支持摄像头");
    return;
  }

  startButton.disabled = true;
  startButton.querySelector("span").textContent = "正在加载识别模型";
  setSystemStatus("idle", "正在加载手部模型");

  try {
    const hands = new window.Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/${file}`,
    });
    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.72,
      minTrackingConfidence: 0.68,
      selfieMode: true,
    });
    hands.onResults(onHandResults);
    runtime.handsInstance = hands;

    if (typeof hands.initialize === "function") await hands.initialize();
    runtime.modelReady = true;
    setSystemStatus("idle", "正在启动摄像头");

    const cameraFeed = new window.Camera(inputVideo, {
      onFrame: async () => {
        if (inputVideo.readyState < 2) return;
        try {
          await hands.send({ image: inputVideo });
        } catch (error) {
          handleHandsRuntimeError(error);
        }
      },
      width: 960,
      height: 640,
      facingMode: "user",
    });
    runtime.cameraFeed = cameraFeed;
    await cameraFeed.start();

    runtime.handsStarted = true;
    cameraPreview.classList.add("is-live");
    welcome.classList.add("is-hidden");
    setSystemStatus("active", "识别模型已就绪");
    gestureLabel.textContent = "正在校准完整手掌";
    gestureHint.textContent = "先张开手掌停留约半秒"
    gestureGlyph.textContent = "◉";
  } catch (error) {
    console.error(error);
    startButton.disabled = false;
    startButton.querySelector("span").textContent = "重新启用手势";
    const cameraDenied = error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError";
    setSystemStatus("error", cameraDenied ? "摄像头权限被拒绝" : "手势初始化失败");
    showToast(cameraDenied
      ? "请允许摄像头权限后重试，或先用鼠标浏览。"
      : "手部识别模型没有成功启动。请关闭广告拦截/VPN后刷新页面重试。"
    );
  }
}

function handleHandsRuntimeError(error) {
  console.error(error);
  if (runtime.handsErrorShown) return;
  runtime.handsErrorShown = true;
  setSystemStatus("error", "手部识别运行失败");
  showToast("手部识别运行失败。请刷新页面，并确保浏览器允许 WebAssembly 和摄像头。 ");
}

function setSystemStatus(type, text) {
  systemStatus.classList.toggle("is-active", type === "active");
  systemStatus.classList.toggle("is-error", type === "error");
  systemStatusText.textContent = text;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 4200);
}

function createStars() {
  const count = Math.round(3600 * PARTICLE_SCALE);
  const random = mulberry32(9173);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const brightness = new Float32Array(count);
  const palette = [new THREE.Color(0x8be7ff), new THREE.Color(0x547dff), new THREE.Color(0xedefff), new THREE.Color(0x69a6ff)];

  for (let i = 0; i < count; i += 1) {
    const radius = 24 + random() * 78;
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(2 * random() - 1);
    const sinPhi = Math.sin(phi);
    positions[i * 3] = radius * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * sinPhi * Math.sin(theta);
    const color = palette[Math.floor(random() * palette.length)].clone();
    color.multiplyScalar(0.45 + random() * 0.55);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    sizes[i] = 0.07 + Math.pow(random(), 7) * 0.42;
    brightness[i] = 0.22 + random() * 0.75;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aBrightness", new THREE.BufferAttribute(brightness, 1));
  starFieldRoot.add(new THREE.Points(geometry, createGlowMaterial({ opacity: 0.72, softness: 0.45 })));
}

function createRings() {
  const random = mulberry32(2209);
  const ringA = createRingGeometry(6.28, 7.45, Math.round(9000 * PARTICLE_SCALE), 0.24, random, 0x4cc9ff, 0x1c63ff);
  ringA.material.uniforms.uOpacity.value = 0.6;
  const ringB = createRingGeometry(7.95, 9.05, Math.round(6500 * PARTICLE_SCALE), 0.13, random, 0x86eaff, 0x285dff);
  ringB.material.uniforms.uOpacity.value = 0.46;
  ringRoot.add(ringA, ringB);
  ringRoot.rotation.set(1.08, 0.15, -0.18);

  const orbitLineMaterial = new THREE.MeshBasicMaterial({
    color: 0x48ceff,
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const innerLine = new THREE.Mesh(new THREE.TorusGeometry(6.88, 0.025, 5, 200), orbitLineMaterial);
  const outerLine = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.018, 5, 220), orbitLineMaterial.clone());
  innerLine.rotation.x = Math.PI / 2;
  outerLine.rotation.x = Math.PI / 2;
  outerLine.material.opacity = 0.055;
  ringRoot.add(innerLine, outerLine);
}

function createRingGeometry(inner, outer, count, thickness, random, colorA, colorB) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const brightness = new Float32Array(count);
  const start = new THREE.Color(colorA);
  const end = new THREE.Color(colorB);

  for (let i = 0; i < count; i += 1) {
    const radius = Math.sqrt(inner * inner + random() * (outer * outer - inner * inner));
    const angle = random() * Math.PI * 2;
    const bandNoise = (random() + random() + random() - 1.5) / 1.5;
    const y = bandNoise * thickness + Math.sin(angle * 5 + radius * 2.4) * thickness * 0.22;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    const color = start.clone().lerp(end, Math.pow(random(), 0.72));
    const flare = 0.55 + random() * 0.45;
    colors[i * 3] = color.r * flare;
    colors[i * 3 + 1] = color.g * flare;
    colors[i * 3 + 2] = color.b * flare;
    sizes[i] = 0.07 + random() * 0.2 + (random() > 0.985 ? 0.3 : 0);
    brightness[i] = 0.38 + random() * 0.62;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aBrightness", new THREE.BufferAttribute(brightness, 1));
  return new THREE.Points(geometry, createGlowMaterial({ opacity: 0.94, softness: 0.46 }));
}

function createEarthBase() {
  const oceanShell = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_RADIUS * 0.992, 72, 48),
    new THREE.MeshBasicMaterial({ color: 0x031b20, transparent: true, opacity: 0.82, depthWrite: true }),
  );
  globeRoot.add(oceanShell);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_RADIUS * 1.105, 72, 48),
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0x3fb98d) } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDirection;
        void main() {
          vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDirection = normalize(-viewPosition.xyz);
          gl_Position = projectionMatrix * viewPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vViewDirection;
        void main() {
          float rim = pow(max(0.0, 0.68 - dot(vNormal, vViewDirection)), 2.4);
          gl_FragColor = vec4(uColor, rim * 0.44);
        }
      `,
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  globeRoot.add(atmosphere);
}

async function loadWorldData() {
  try {
    setDataState("loading", "正在点亮国家与首都");
    const response = await fetch(WORLD_URL);
    if (!response.ok) throw new Error(`World data HTTP ${response.status}`);
    const topology = await response.json();
    const featureCollection = topojsonFeature(topology, topology.objects.countries);
    runtime.countries = featureCollection.features;
    runtime.countryLabels = runtime.countries
      .map((feature) => {
        const [lon, lat] = geoCentroid(feature);
        return {
          feature,
          lon,
          lat,
          vector: latLonToVector(lat, lon, EARTH_RADIUS * 1.018),
          name: COUNTRY_NAMES_ZH[feature.properties?.name] || feature.properties?.name || "未命名国家",
        };
      })
      .filter((item) => Number.isFinite(item.lon) && Number.isFinite(item.lat));

    const land = topojsonMerge(topology, topology.objects.countries.geometries);
    buildGlobe(featureCollection, land);
    buildCountryLines(runtime.countries);
    buildCapitalMarkers();
    runtime.worldReady = true;
    setDataState("ready", `${runtime.countries.length} 个国家 · 正在获取首都天气`);
    void refreshWeather();
    if (runtime.weatherTimer) window.clearInterval(runtime.weatherTimer);
    runtime.weatherTimer = window.setInterval(refreshWeather, WEATHER_REFRESH_MS);
  } catch (error) {
    console.error(error);
    buildFallbackGlobe();
    setDataState("error", "世界数据加载失败 · 已启用简化地球");
    showToast("无法读取完整国家数据，当前使用简化地球；手势与星环仍可正常使用。");
  }
}

function buildGlobe(featureCollection, landGeometry) {
  const width = 1024;
  const height = 512;
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = width;
  maskCanvas.height = height;
  const context = maskCanvas.getContext("2d", { willReadFrequently: true });
  const projection = geoEquirectangular()
    .translate([width / 2, height / 2])
    .scale(width / (Math.PI * 2))
    .precision(0.1);

  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#fff";
  context.beginPath();
  geoPath(projection, context)(landGeometry);
  context.fill();

  const mask = context.getImageData(0, 0, width, height).data;
  const count = Math.round(52000 * PARTICLE_SCALE);
  const random = mulberry32(4417);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const brightness = new Float32Array(count);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const northernSeason = getSeasonIndexForDate(new Date());

  for (let i = 0; i < count; i += 1) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const ringRadius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * ringRadius;
    const z = Math.sin(theta) * ringRadius;
    const lat = Math.asin(y);
    const lon = Math.atan2(z, x);
    const px = Math.min(width - 1, Math.max(0, Math.floor(((lon + Math.PI) / (Math.PI * 2)) * width)));
    const py = Math.min(height - 1, Math.max(0, Math.floor(((Math.PI / 2 - lat) / Math.PI) * height)));
    const isLand = mask[(py * width + px) * 4] > 112;
    const radius = EARTH_RADIUS + (random() - 0.5) * 0.015;
    positions[i * 3] = x * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = z * radius;

    const seasonIndex = lat >= 0 ? northernSeason : (northernSeason + 2) % 4;
    const color = ecologicalPointColor(lat, isLand, seasonIndex, random);
    if (isLand) {
      sizes[i] = 0.05 + random() * 0.09 + (random() > 0.99 ? 0.1 : 0);
      brightness[i] = 0.5 + random() * 0.34;
    } else {
      sizes[i] = 0.03 + random() * 0.052;
      brightness[i] = 0.2 + random() * 0.28;
    }
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aBrightness", new THREE.BufferAttribute(brightness, 1));

  if (runtime.globePoints) {
    globeRoot.remove(runtime.globePoints);
    runtime.globePoints.geometry.dispose();
    runtime.globePoints.material.dispose();
  }
  runtime.globePoints = new THREE.Points(geometry, createGlowMaterial({ opacity: 0.98, softness: 0.5 }));
  runtime.globePoints.renderOrder = 2;
  globeRoot.add(runtime.globePoints);
}

function buildCountryLines(countries) {
  const positions = [];
  for (const feature of countries) {
    for (const ring of geometryRings(feature.geometry)) {
      for (let i = 0; i < ring.length - 1; i += 1) {
        const [lonA, latA] = ring[i];
        const [lonB, latB] = ring[i + 1];
        if (Math.abs(lonA - lonB) > 180) continue;
        const a = latLonToVector(latA, lonA, EARTH_RADIUS * 1.013);
        const b = latLonToVector(latB, lonB, EARTH_RADIUS * 1.013);
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0x67ddff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  runtime.countryLines = new THREE.LineSegments(geometry, material);
  runtime.countryLines.renderOrder = 3;
  globeRoot.add(runtime.countryLines);
}

function buildCapitalMarkers() {
  runtime.capitals = CAPITALS
    .filter((capital) => Number.isFinite(capital.lat) && Number.isFinite(capital.lon))
    .map((capital) => ({
      ...capital,
      vector: latLonToVector(capital.lat, capital.lon, EARTH_RADIUS * 1.026),
    }));
  runtime.capitalsByIso = new Map(runtime.capitals.map((capital) => [capital.ccn3, capital]));

  if (runtime.capitalPoints) {
    globeRoot.remove(runtime.capitalPoints);
    runtime.capitalPoints.geometry.dispose();
    runtime.capitalPoints.material.dispose();
  }

  const count = runtime.capitals.length;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  runtime.capitals.forEach((capital, index) => {
    positions[index * 3] = capital.vector.x;
    positions[index * 3 + 1] = capital.vector.y;
    positions[index * 3 + 2] = capital.vector.z;
    sizes[index] = 0.105 + (index % 5) * 0.006;
    phases[index] = (index * 0.61803398875) % 1;
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  runtime.capitalPoints = new THREE.Points(geometry, createCapitalMaterial());
  runtime.capitalPoints.renderOrder = 4;
  globeRoot.add(runtime.capitalPoints);
}

function createCapitalMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uScale: { value: 800 },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      uniform float uScale;
      varying float vPhase;
      void main() {
        vPhase = aPhase;
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uScale / max(1.0, -viewPosition.z), 6.0, 25.0);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uTime;
      varying float vPhase;
      void main() {
        vec2 centered = gl_PointCoord - vec2(0.5);
        float radius = length(centered);
        float diamond = 1.0 - smoothstep(0.19, 0.29, abs(centered.x) + abs(centered.y));
        float core = smoothstep(0.12, 0.0, radius);
        float ring = smoothstep(0.035, 0.0, abs(radius - 0.31));
        float pulse = 0.78 + 0.22 * sin(uTime * 2.8 + vPhase * 6.28318);
        float alpha = (diamond * 0.32 + core * 0.9 + ring * 0.72) * pulse * uOpacity;
        if (alpha < 0.015) discard;
        vec3 color = mix(vec3(1.0, 0.69, 0.12), vec3(1.0, 0.98, 0.78), core);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

function readCachedCapitalWeather() {
  try {
    const raw = sessionStorage.getItem(CAPITAL_WEATHER_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached || !Array.isArray(cached.items) || !cached.items.length) return null;
    if (Date.now() - Number(cached.at || 0) > WEATHER_REFRESH_MS) return null;
    return cached;
  } catch {
    return null;
  }
}

async function refreshWeather() {
  if (runtime.weatherLoading || runtime.capitals.length === 0) return;
  const cached = readCachedCapitalWeather();
  if (cached) {
    runtime.weatherByIso = new Map(cached.items.map((item) => [item.id, item]));
    runtime.weatherUpdatedAt = new Date(cached.at);
    const time = runtime.weatherUpdatedAt.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
    dataStateText.textContent = `${runtime.countries.length} 个国家 · ${runtime.weatherByIso.size} 个首都实时天气 · ${time} 更新`;
    return;
  }
  runtime.weatherLoading = true;
  dataStateText.textContent = `正在获取 ${runtime.capitals.length} 个首都的实时天气`;

  try {
    const batches = chunkArray(runtime.capitals, 45);
    const settled = await Promise.allSettled(batches.map(fetchWeatherBatch));
    const weather = new Map();

    for (const result of settled) {
      if (result.status !== "fulfilled") continue;
      for (const item of result.value) weather.set(item.id, item);
    }

    if (weather.size === 0) throw new Error("No weather data");
    runtime.weatherByIso = weather;
    runtime.weatherUpdatedAt = new Date();
    try {
      sessionStorage.setItem(CAPITAL_WEATHER_CACHE_KEY, JSON.stringify({ at: runtime.weatherUpdatedAt.getTime(), items: [...weather.values()] }));
    } catch {
      // sessionStorage can be unavailable in private / embedded contexts; the site still works without it.
    }
    const time = runtime.weatherUpdatedAt.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
    dataStateText.textContent = `${runtime.countries.length} 个国家 · ${weather.size} 个首都实时天气 · ${time} 更新`;
  } catch (error) {
    console.error(error);
    showToast("实时天气暂时不可用，地球与手势交互仍可正常使用。");
    dataStateText.textContent = "实时天气暂时不可用 · 将自动重试";
  } finally {
    runtime.weatherLoading = false;
  }
}

async function fetchWeatherBatch(capitals) {
  const url = new URL(WEATHER_URL);
  url.searchParams.set("latitude", capitals.map((capital) => capital.lat).join(","));
  url.searchParams.set("longitude", capitals.map((capital) => capital.lon).join(","));
  url.searchParams.set("current", "temperature_2m,weather_code,wind_speed_10m,is_day");
  url.searchParams.set("timezone", "auto");

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Weather HTTP ${response.status}`);
  const payload = await response.json();
  const rows = Array.isArray(payload) ? payload : [payload];

  return rows.map((row, index) => {
    const info = weatherInfo(row.current?.weather_code, row.current?.is_day);
    return {
      id: capitals[index].id || capitals[index].ccn3,
      temperature: row.current?.temperature_2m,
      windSpeed: row.current?.wind_speed_10m,
      code: row.current?.weather_code,
      icon: info.icon,
      label: info.label,
      updatedAt: row.current?.time,
    };
  });
}

function weatherInfo(code, isDay) {
  const value = Number(code);
  if (value === 0) return isDay ? { icon: "☀", label: "晴" } : { icon: "☾", label: "晴夜" };
  if (value <= 2) return { icon: "◒", label: "多云间晴" };
  if (value === 3) return { icon: "☁", label: "阴" };
  if (value === 45 || value === 48) return { icon: "≋", label: "雾" };
  if (value >= 51 && value <= 57) return { icon: "☂", label: "毛毛雨" };
  if (value >= 61 && value <= 67) return { icon: "☔", label: "雨" };
  if (value >= 71 && value <= 77) return { icon: "❄", label: "雪" };
  if (value >= 80 && value <= 82) return { icon: "☔", label: "阵雨" };
  if (value === 85 || value === 86) return { icon: "❄", label: "阵雪" };
  if (value >= 95) return { icon: "ϟ", label: "雷雨" };
  return { icon: "·", label: "未知" };
}

function chunkArray(items, size) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
  return chunks;
}


function buildFallbackGlobe() {
  const width = 1024;
  const height = 512;
  const fallbackCanvas = document.createElement("canvas");
  fallbackCanvas.width = width;
  fallbackCanvas.height = height;
  const context = fallbackCanvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#fff";
  const regions = [
    [[-168,72],[-125,72],[-65,62],[-52,46],[-78,8],[-119,-22],[-151,-8],[-168,40]],
    [[-82,12],[-35,7],[-34,-25],[-53,-56],[-73,-54],[-79,-25]],
    [[-12,72],[30,70],[80,76],[160,62],[178,8],[145,-10],[115,-34],[45,-34],[28,15],[5,35]],
    [[-18,36],[8,37],[40,31],[51,11],[40,-35],[12,-35],[-15,5]],
    [[112,-11],[154,-11],[153,-39],[137,-44],[114,-38]],
    [[-55,83],[-20,82],[-28,60],[-58,57],[-68,75]],
  ];

  for (const region of regions) {
    context.beginPath();
    region.forEach(([lon, lat], index) => {
      const x = ((lon + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.fill();
  }

  const mask = context.getImageData(0, 0, width, height).data;
  const count = Math.round(42000 * PARTICLE_SCALE);
  const random = mulberry32(9917);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const brightness = new Float32Array(count);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i += 1) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const ringRadius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * ringRadius;
    const z = Math.sin(theta) * ringRadius;
    const lon = Math.atan2(z, x);
    const lat = Math.asin(y);
    const px = Math.min(width - 1, Math.floor(((lon + Math.PI) / (Math.PI * 2)) * width));
    const py = Math.min(height - 1, Math.floor(((Math.PI / 2 - lat) / Math.PI) * height));
    const isLand = mask[(py * width + px) * 4] > 112;
    positions[i * 3] = x * EARTH_RADIUS;
    positions[i * 3 + 1] = y * EARTH_RADIUS;
    positions[i * 3 + 2] = z * EARTH_RADIUS;
    const seasonIndex = lat >= 0 ? getSeasonIndexForDate(new Date()) : (getSeasonIndexForDate(new Date()) + 2) % 4;
    const color = ecologicalPointColor(lat, isLand, seasonIndex, random);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    sizes[i] = isLand ? 0.05 + random() * 0.09 : 0.03 + random() * 0.052;
    brightness[i] = isLand ? 0.52 + random() * 0.34 : 0.2 + random() * 0.28;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aBrightness", new THREE.BufferAttribute(brightness, 1));
  runtime.globePoints = new THREE.Points(geometry, createGlowMaterial({ opacity: 0.98, softness: 0.5 }));
  globeRoot.add(runtime.globePoints);
}

function geometryRings(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return geometry.coordinates;
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat();
  if (geometry.type === "GeometryCollection") return geometry.geometries.flatMap(geometryRings);
  return [];
}

function latLonToVector(lat, lon, radius) {
  const phi = THREE.MathUtils.degToRad(lat);
  const lambda = THREE.MathUtils.degToRad(lon);
  const cosPhi = Math.cos(phi);
  return new THREE.Vector3(
    radius * cosPhi * Math.cos(lambda),
    radius * Math.sin(phi),
    radius * cosPhi * Math.sin(lambda),
  );
}

function createSearchMarker() {
  const markerCanvas = document.createElement("canvas");
  markerCanvas.width = 128;
  markerCanvas.height = 128;
  const context = markerCanvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 58);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.16, "rgba(255,214,91,0.98)");
  gradient.addColorStop(0.42, "rgba(255,181,45,0.5)");
  gradient.addColorStop(1, "rgba(255,164,20,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = "rgba(255,244,190,0.9)";
  context.lineWidth = 4;
  context.beginPath();
  context.arc(64, 64, 33, 0, Math.PI * 2);
  context.stroke();

  const texture = new THREE.CanvasTexture(markerCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
  runtime.searchMarker = new THREE.Sprite(material);
  runtime.searchMarker.scale.setScalar(0.62);
  runtime.searchMarker.visible = false;
  runtime.searchMarker.renderOrder = 8;
  globeRoot.add(runtime.searchMarker);
}

function populateCountrySelect() {
  const countries = new Map();
  for (const capital of CAPITALS) {
    if (!capital.cca2 || countries.has(capital.cca2)) continue;
    const chineseName = COUNTRY_NAMES_ZH[capital.country] || capital.country;
    countries.set(capital.cca2, { code: capital.cca2, chineseName, englishName: capital.country });
  }
  const sorted = [...countries.values()].sort((a, b) => a.chineseName.localeCompare(b.chineseName, "zh-CN"));
  for (const country of sorted) {
    const option = document.createElement("option");
    option.value = country.code;
    option.textContent = `${country.chineseName} / ${country.englishName}`;
    countryFilter.appendChild(option);
  }
}

function bindSearch() {
  placeSearch.addEventListener("input", () => {
    clearSearch.classList.toggle("is-visible", Boolean(placeSearch.value.trim()));
    window.clearTimeout(runtime.searchTimer);
    runtime.searchTimer = window.setTimeout(() => searchPlaces(placeSearch.value), 380);
  });

  placeSearch.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveSearchSelection(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveSearchSelection(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = runtime.searchItems[runtime.searchActiveIndex] || runtime.searchItems[0];
      if (item) selectSearchPlace(item);
    } else if (event.key === "Escape") {
      closeSearchResults();
    }
  });

  countryFilter.addEventListener("change", () => {
    if (placeSearch.value.trim()) searchPlaces(placeSearch.value);
    placeSearch.focus();
  });

  clearSearch.addEventListener("click", () => {
    placeSearch.value = "";
    clearSearch.classList.remove("is-visible");
    closeSearchResults();
    if (runtime.searchMarker) runtime.searchMarker.visible = false;
    runtime.locationLocked = false;
    runtime.searchFocusUntil = 0;
    placeSearch.focus();
  });

  searchResults.addEventListener("click", (event) => {
    const button = event.target.closest(".search-result");
    if (!button) return;
    const index = Number(button.dataset.index);
    if (runtime.searchItems[index]) selectSearchPlace(runtime.searchItems[index]);
  });

  closeLocationWeather.addEventListener("click", closeLocationWeatherPanel);

  document.addEventListener("pointerdown", (event) => {
    if (!searchPanel.contains(event.target)) closeSearchResults();
  });
}

async function searchPlaces(rawQuery) {
  const query = String(rawQuery || "").trim();
  if (query.length < 1) {
    runtime.searchItems = [];
    closeSearchResults();
    return;
  }

  runtime.searchController?.abort();
  runtime.searchController = new AbortController();
  const requestId = ++runtime.searchRequestId;
  const url = new URL(PHOTON_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "30");

  try {
    const response = await fetch(url, { signal: runtime.searchController.signal });
    if (!response.ok) throw new Error(`Search HTTP ${response.status}`);
    const payload = await response.json();
    if (requestId !== runtime.searchRequestId) return;
    const countryCode = countryFilter.value;
    runtime.searchItems = (payload.features || [])
      .filter((feature) => feature.geometry?.coordinates?.length >= 2)
      .filter((feature) => !countryCode || feature.properties?.countrycode === countryCode)
      .filter((feature) => feature.properties?.name)
      .slice(0, 12)
      .map((feature) => {
        const properties = feature.properties || {};
        const contextParts = [properties.city, properties.district, properties.county, properties.state, properties.country]
          .filter((value, index, values) => value && value !== properties.name && values.indexOf(value) === index);
        return {
          name: properties.name,
          context: contextParts.join(" · "),
          type: properties.type || properties.osm_value || "place",
          countryCode: properties.countrycode || "",
          lat: Number(feature.geometry.coordinates[1]),
          lon: Number(feature.geometry.coordinates[0]),
        };
      });
    renderSearchResults(query);
  } catch (error) {
    if (error?.name === "AbortError") return;
    console.error(error);
    runtime.searchItems = [];
    renderSearchResults(query, "地点搜索暂时不可用");
  }
}

function renderSearchResults(query, errorMessage = "") {
  searchResults.replaceChildren();
  runtime.searchActiveIndex = -1;
  if (errorMessage) {
    const empty = document.createElement("div");
    empty.className = "search-empty";
    empty.textContent = errorMessage;
    searchResults.appendChild(empty);
  } else if (runtime.searchItems.length === 0) {
    const empty = document.createElement("div");
    empty.className = "search-empty";
    empty.textContent = `没有找到“${query}”`;
    searchResults.appendChild(empty);
  } else {
    runtime.searchItems.forEach((item, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "search-result";
      button.dataset.index = String(index);
      button.setAttribute("role", "option");
      button.innerHTML = `<strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.context || item.countryCode)}</small><em>${escapeHtml(item.type.toUpperCase())}</em>`;
      searchResults.appendChild(button);
    });
  }
  searchResults.classList.add("is-open");
}

function moveSearchSelection(direction) {
  if (!runtime.searchItems.length) return;
  runtime.searchActiveIndex = (runtime.searchActiveIndex + direction + runtime.searchItems.length) % runtime.searchItems.length;
  for (const [index, element] of [...searchResults.querySelectorAll(".search-result")].entries()) {
    element.classList.toggle("is-active", index === runtime.searchActiveIndex);
  }
  searchResults.querySelector(".search-result.is-active")?.scrollIntoView({ block: "nearest" });
}

function closeSearchResults() {
  searchResults.classList.remove("is-open");
  runtime.searchActiveIndex = -1;
}

function selectSearchPlace(item) {
  activateGlobeLocation({
    name: item.name,
    context: item.context || item.countryCode || "",
    lat: item.lat,
    lon: item.lon,
    type: item.type,
  });
}

function activateGlobeLocation(location) {
  if (!Number.isFinite(location.lat) || !Number.isFinite(location.lon)) return;
  placeSearch.value = location.name || "";
  clearSearch.classList.add("is-visible");
  closeSearchResults();
  welcome.classList.add("is-hidden");
  focusLocation(location.lat, location.lon);
  void loadLocationWeather(location);
  showToast(`已定位：${location.name}${location.context ? " · " + location.context : ""}`);
}

function handleGlobeClick(event) {
  if (orbit.distance > 16) return;
  const candidates = [];
  const cameraDirection = camera.position.clone().normalize();

  const addCandidate = (location, weight = 1) => {
    if (!Number.isFinite(location.lat) || !Number.isFinite(location.lon)) return;
    const worldPosition = latLonToVector(location.lat, location.lon, EARTH_RADIUS * 1.025).applyMatrix4(globeRoot.matrixWorld);
    const facing = worldPosition.clone().normalize().dot(cameraDirection);
    if (facing < 0.22) return;
    const projected = worldPosition.clone().project(camera);
    if (!Number.isFinite(projected.x) || !Number.isFinite(projected.y)) return;
    const x = (projected.x * 0.5 + 0.5) * innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * innerHeight;
    const distance = Math.hypot(x - event.clientX, y - event.clientY);
    if (distance <= 34) candidates.push({ ...location, distance, score: distance / weight });
  };

  for (const capital of runtime.capitals) {
    addCandidate({
      name: capital.capital,
      context: CAPITALS.find((item) => item.ccn3 === capital.ccn3)?.country || "",
      lat: capital.lat,
      lon: capital.lon,
      type: "首都",
    }, 1.18);
  }

  if (runtime.cityIndexReady) {
    for (const city of runtime.activeCities) {
      addCandidate({
        name: city.name,
        context: city.area || city.country,
        lat: city.lat,
        lon: city.lon,
        type: CITY_TYPE_LABELS[city.type] || "地点",
      }, 1);
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  if (candidates[0]) activateGlobeLocation(candidates[0]);
}

async function loadLocationWeather(item) {
  runtime.selectedLocation = item;
  runtime.locationWeatherController?.abort();
  runtime.locationWeatherController = new AbortController();
  locationWeather.hidden = false;
  requestAnimationFrame(() => locationWeather.classList.add("is-visible"));
  weatherCountry.textContent = item.context || item.countryCode || "地点天气";
  weatherPlace.textContent = item.name;
  weatherUpdated.textContent = "正在获取实时天气";
  weatherNowIcon.textContent = "◌";
  weatherNowTemp.textContent = "--°";
  weatherNowLabel.textContent = "正在加载";
  weatherNowFeels.textContent = "体感 --°";
  weatherHumidity.textContent = "--%";
  weatherWind.textContent = "-- km/h";
  forecastDays.innerHTML = '<div class="weather-loading">正在获取未来三天天气…</div>';

  const url = new URL(WEATHER_URL);
  url.searchParams.set("latitude", String(item.lat));
  url.searchParams.set("longitude", String(item.lon));
  url.searchParams.set("current", "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day");
  url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min");
  url.searchParams.set("forecast_days", "4");
  url.searchParams.set("timezone", "auto");

  try {
    const response = await fetch(url, { signal: runtime.locationWeatherController.signal });
    if (!response.ok) throw new Error(`Weather HTTP ${response.status}`);
    const payload = await response.json();
    renderLocationWeather(item, payload);
    window.clearTimeout(runtime.locationWeatherTimer);
    runtime.locationWeatherTimer = window.setTimeout(() => {
      if (runtime.selectedLocation) void loadLocationWeather(runtime.selectedLocation);
    }, WEATHER_REFRESH_MS);
  } catch (error) {
    if (error?.name === "AbortError") return;
    console.error(error);
    weatherUpdated.textContent = "天气获取失败";
    weatherNowLabel.textContent = "暂时不可用";
    forecastDays.innerHTML = '<div class="weather-loading">无法获取该地点的天气，请稍后重试。</div>';
  }
}

function renderLocationWeather(item, payload) {
  const current = payload.current || {};
  const info = weatherInfo(current.weather_code, current.is_day);
  const updateTime = current.time ? current.time.replace("T", " ") : new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  weatherUpdated.textContent = `更新 ${updateTime} · ${payload.timezone || "当地时间"}`;
  weatherNowIcon.textContent = info.icon;
  weatherNowTemp.textContent = Number.isFinite(current.temperature_2m) ? `${Math.round(current.temperature_2m)}°` : "--°";
  weatherNowLabel.textContent = info.label;
  weatherNowFeels.textContent = `体感 ${Number.isFinite(current.apparent_temperature) ? Math.round(current.apparent_temperature) + "°" : "--°"}`;
  weatherHumidity.textContent = Number.isFinite(current.relative_humidity_2m) ? `${Math.round(current.relative_humidity_2m)}%` : "--%";
  weatherWind.textContent = Number.isFinite(current.wind_speed_10m) ? `${Math.round(current.wind_speed_10m)} km/h` : "-- km/h";

  const daily = payload.daily || {};
  const dates = daily.time || [];
  const codes = daily.weather_code || [];
  const highs = daily.temperature_2m_max || [];
  const lows = daily.temperature_2m_min || [];
  forecastDays.replaceChildren();

  for (let index = 1; index <= 3 && index < dates.length; index += 1) {
    const dayInfo = weatherInfo(codes[index], 1);
    const row = document.createElement("div");
    row.className = "forecast-row";
    row.innerHTML = `<time>${formatForecastDate(dates[index])}</time><span class="forecast-icon">${dayInfo.icon}</span><b>${dayInfo.label}</b><strong>${Math.round(highs[index])}°<small> / ${Math.round(lows[index])}°</small></strong>`;
    forecastDays.appendChild(row);
  }

  if (!forecastDays.children.length) {
    forecastDays.innerHTML = '<div class="weather-loading">暂无未来天气数据</div>';
  }
}

function formatForecastDate(dateString) {
  const date = new Date(`${dateString}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric", weekday: "short" });
}

function closeLocationWeatherPanel() {
  runtime.locationWeatherController?.abort();
  runtime.selectedLocation = null;
  window.clearTimeout(runtime.locationWeatherTimer);
  locationWeather.classList.remove("is-visible");
  window.setTimeout(() => {
    if (!locationWeather.classList.contains("is-visible")) locationWeather.hidden = true;
  }, 320);
}

function focusLocation(lat, lon) {
  const localDirection = latLonToVector(lat, lon, 1);
  const worldDirection = localDirection.applyEuler(new THREE.Euler(0, globeRoot.rotation.y, 0)).normalize();
  orbit.targetYaw = Math.atan2(worldDirection.x, worldDirection.z);
  orbit.targetPitch = THREE.MathUtils.clamp(Math.asin(worldDirection.y), -1.08, 1.08);
  orbit.targetDistance = 6.72;
  orbit.lastInteraction = performance.now();
  runtime.searchFocusUntil = performance.now() + 9000;
  runtime.locationLocked = true;
  if (runtime.searchMarker) {
    runtime.searchMarker.position.copy(latLonToVector(lat, lon, EARTH_RADIUS * 1.035));
    runtime.searchMarker.visible = true;
    runtime.searchMarker.userData.target = { lat, lon };
  }
}

function getSeasonIndexForDate(date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const day = Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86400000);
  if (day >= 79 && day < 172) return 0;
  if (day >= 172 && day < 266) return 1;
  if (day >= 266 && day < 355) return 2;
  return 3;
}

function getSeasonInfo(latitude, date = new Date()) {
  const northernSeason = getSeasonIndexForDate(date);
  const seasonIndex = latitude >= 0 ? northernSeason : (northernSeason + 2) % 4;
  const names = ["春季", "夏季", "秋季", "冬季"];
  const icons = ["🌱", "☀", "🍂", "❄"];
  const keys = ["spring", "summer", "autumn", "winter"];
  const hemisphere = latitude >= 0 ? "北半球" : "南半球";
  return {
    index: seasonIndex,
    key: keys[seasonIndex],
    icon: icons[seasonIndex],
    label: `${hemisphere} · ${names[seasonIndex]}`,
  };
}

function ecologicalPointColor(latitude, isLand, seasonIndex, random) {
  if (!isLand) {
    return new THREE.Color().setHSL(0.55 + random() * 0.025, 0.76, 0.08 + random() * 0.08);
  }

  const absoluteLatitude = Math.abs(latitude);
  if (absoluteLatitude < 23.44) {
    return new THREE.Color().setHSL(
      0.31 + random() * 0.035,
      0.7 + random() * 0.12,
      0.2 + random() * 0.14,
    );
  }

  const seasonalPalette = [
    new THREE.Color().setHSL(0.3, 0.68, 0.31),
    new THREE.Color().setHSL(0.34, 0.78, 0.24),
    new THREE.Color().setHSL(0.095, 0.72, 0.34),
    new THREE.Color().setHSL(0.51, 0.25, 0.37),
  ];
  const color = seasonalPalette[seasonIndex].clone();
  if (absoluteLatitude > 52) color.offsetHSL(-0.01, -0.08, -0.08);
  if (absoluteLatitude > 66 && seasonIndex === 3) color.lerp(new THREE.Color(0xd9f2ff), 0.42);
  return color.offsetHSL((random() - 0.5) * 0.025, (random() - 0.5) * 0.1, (random() - 0.5) * 0.12);
}

function getVisibleLocalDirection() {
  const direction = camera.position.lengthSq() > 0.001
    ? camera.position.clone()
    : new THREE.Vector3(0, 0, 1);
  return direction.applyQuaternion(globeRoot.quaternion.clone().invert()).normalize();
}

function getVisibleRegion() {
  const direction = getVisibleLocalDirection();
  return {
    lat: THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1))),
    lon: THREE.MathUtils.radToDeg(Math.atan2(direction.z, direction.x)),
  };
}

function updateSeasonBadge(force = false) {
  const now = performance.now();
  if (!force && now - runtime.lastSeasonUpdate < 450) return;
  runtime.lastSeasonUpdate = now;
  const region = getVisibleRegion();
  const key = `${Math.round(region.lat / 2)}_${Math.round(region.lon / 2)}`;
  if (!force && key === runtime.seasonKey) return;
  runtime.seasonKey = key;
  const season = getSeasonInfo(region.lat);
  seasonIcon.textContent = season.icon;
  seasonRegion.textContent = `${Math.abs(region.lat).toFixed(0)}°${region.lat >= 0 ? "N" : "S"} · ${Math.abs(region.lon).toFixed(0)}°${region.lon >= 0 ? "E" : "W"}`;
  seasonLabel.textContent = season.label;
  seasonBadge.className = `season-badge season-${season.key}`;
  seasonBadge.classList.add("is-changing");
  window.setTimeout(() => seasonBadge.classList.remove("is-changing"), 420);
}

function createLabelPool(count) {
  for (let i = 0; i < count; i += 1) {
    const element = document.createElement("div");
    element.className = "world-label";
    labelLayer.appendChild(element);
    runtime.labels.push(element);
  }
}

function createCityLabelPool(count) {
  for (let i = 0; i < count; i += 1) {
    const element = document.createElement("div");
    element.className = "world-label city";
    labelLayer.appendChild(element);
    runtime.cityLabels.push(element);
  }
}

function loadCityIndex() {
  if (window.CITY_INDEX) {
    runtime.cityIndexReady = true;
    return Promise.resolve();
  }
  if (runtime.cityIndexLoading) return runtime.cityIndexLoading;

  runtime.cityIndexLoading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CITY_INDEX_URL;
    script.async = true;
    script.onload = () => {
      runtime.cityIndexReady = Boolean(window.CITY_INDEX?.tiles);
      runtime.cityIndexLoading = false;
      resolve();
    };
    script.onerror = () => {
      runtime.cityIndexLoading = false;
      showToast("主要城市数据加载失败，请刷新页面后重试。");
      reject(new Error("City index failed to load"));
    };
    document.head.appendChild(script);
  });
  return runtime.cityIndexLoading;
}

function updateCityRegion() {
  if (!runtime.cityIndexReady || !window.CITY_INDEX?.tiles) return;
  const region = getVisibleRegion();
  const tileSize = window.CITY_INDEX.tileSize || 5;
  const latIndex = Math.max(0, Math.min(35, Math.floor((region.lat + 90) / tileSize)));
  const lonIndex = Math.max(0, Math.min(71, Math.floor((region.lon + 180) / tileSize)));
  const key = `${latIndex}_${lonIndex}`;
  if (key === runtime.cityTileKey) return;
  runtime.cityTileKey = key;
  runtime.cityWeatherById = new Map();
  runtime.cityWeatherRequestKey = "";

  const cities = [];
  for (let latOffset = -1; latOffset <= 1; latOffset += 1) {
    const currentLatIndex = latIndex + latOffset;
    if (currentLatIndex < 0 || currentLatIndex > 35) continue;
    for (let lonOffset = -1; lonOffset <= 1; lonOffset += 1) {
      let currentLonIndex = lonIndex + lonOffset;
      if (currentLonIndex < 0) currentLonIndex += 72;
      if (currentLonIndex > 71) currentLonIndex -= 72;
      const tile = window.CITY_INDEX.tiles[`${currentLatIndex}_${currentLonIndex}`];
      if (!tile) continue;
      for (const item of tile) {
        if (item[4] === 0) continue;
        cities.push({
          id: `${item[3]}-${item[0]}-${item[1]}-${item[2]}`,
          name: item[0],
          lat: item[1],
          lon: item[2],
          country: item[3],
          type: item[4],
          population: item[5],
          area: item[6],
          vector: latLonToVector(item[1], item[2], EARTH_RADIUS * 1.031),
        });
      }
    }
  }

  cities.sort((a, b) => b.population - a.population);
  runtime.activeCities = cities.slice(0, 5200);
}

async function refreshVisibleCityWeather(cities) {
  const targets = cities.slice(0, 54).filter((city) => !runtime.cityWeatherById.has(city.id));
  if (!targets.length) return;
  const requestKey = targets.map((city) => city.id).join("|");
  if (runtime.cityWeatherLoading || requestKey === runtime.cityWeatherRequestKey) return;
  runtime.cityWeatherLoading = true;
  runtime.cityWeatherRequestKey = requestKey;

  try {
    const settled = await Promise.allSettled(chunkArray(targets, 45).map(fetchWeatherBatch));
    const weather = new Map(runtime.cityWeatherById);
    for (const result of settled) {
      if (result.status !== "fulfilled") continue;
      for (const item of result.value) weather.set(item.id, item);
    }
    runtime.cityWeatherById = weather;
  } catch (error) {
    console.error(error);
  } finally {
    runtime.cityWeatherLoading = false;
  }
}

function updateWorldLabels() {
  const now = performance.now();
  const labelInterval = orbit.distance < 8.2 ? 85 : 42;
  if (now - runtime.lastLabelUpdate < labelInterval) return;
  runtime.lastLabelUpdate = now;
  const distance = orbit.distance;
  const countryReveal = smoothstep(10.25, 7.9, distance);
  const capitalReveal = smoothstep(9.15, 6.9, distance);
  const cityReveal = smoothstep(6.92, 6.52, distance);
  runtime.labelReveal = countryReveal;
  runtime.capitalReveal = capitalReveal;
  if (runtime.countryLines) runtime.countryLines.material.opacity = countryReveal * 0.28;
  if (runtime.capitalPoints) runtime.capitalPoints.material.uniforms.uOpacity.value = capitalReveal * 0.88;

  if (!runtime.worldReady || countryReveal <= 0.01) {
    runtime.labels.forEach((element) => { element.classList.remove("is-visible"); element.style.opacity = "0"; });
    runtime.cityLabels.forEach((element) => { element.classList.remove("is-visible"); element.style.opacity = "0"; });
    return;
  }

  globeRoot.updateMatrixWorld();
  const cameraDirection = camera.position.clone().normalize();
  const viewport = new THREE.Vector2(innerWidth, innerHeight);
  const weatherPanelRect = locationWeather.classList.contains("is-visible") ? locationWeather.getBoundingClientRect() : null;
  const coversWeatherPanel = (x, y, width, height) => Boolean(weatherPanelRect)
    && x + width * 0.5 > weatherPanelRect.left - 8
    && x - width * 0.5 < weatherPanelRect.right + 8
    && y + height * 0.5 > weatherPanelRect.top - 8
    && y - height * 0.5 < weatherPanelRect.bottom + 8;
  const candidates = [];

  for (const item of runtime.countryLabels) {
    const iso = normalizeCountryId(item.feature.id);
    const capital = runtime.capitalsByIso.get(iso);
    if (!capital) continue;
    const weather = runtime.weatherByIso.get(iso);
    const worldPosition = capital.vector.clone().applyMatrix4(globeRoot.matrixWorld);
    const facing = worldPosition.clone().normalize().dot(cameraDirection);
    if (facing < 0.08) continue;
    const projected = worldPosition.clone().project(camera);
    if (!Number.isFinite(projected.x)) continue;
    candidates.push({
      type: "country",
      text: item.name,
      capital: capital?.capital,
      lat: capital?.lat,
      lon: capital?.lon,
      weather,
      x: (projected.x * 0.5 + 0.5) * viewport.x,
      y: (-projected.y * 0.5 + 0.5) * viewport.y,
      score: facing * 1.5 + (weather ? 0.2 : 0),
      reveal: countryReveal * capitalReveal,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const occupied = [];
  let used = 0;
  const countryLimit = distance < 7.45 ? 12 : runtime.labels.length;

  for (const item of candidates) {
    if (used >= countryLimit) break;
    const width = 176;
    const height = 46;
    const marginX = width * 0.62;
    const marginY = 58;
    if (item.x < marginX || item.x > viewport.x - marginX || item.y < marginY || item.y > viewport.y - marginY) continue;
    if (item.x < 305 && item.y > viewport.y - 255) continue;
    if (item.x > viewport.x - 285 && item.y > viewport.y - 215) continue;
    if (coversWeatherPanel(item.x, item.y, width, height)) continue;
    const box = {
      left: item.x - width / 2,
      right: item.x + width / 2,
      top: item.y - height / 2,
      bottom: item.y + height / 2,
    };
    if (occupied.some((other) => !(box.right < other.left || box.left > other.right || box.bottom < other.top || box.top > other.bottom))) continue;

    const element = runtime.labels[used];
    element.className = "world-label country";
    element.innerHTML = countryLabelMarkup(item);
    element.dataset.location = JSON.stringify({ name: item.capital, context: item.text, lat: item.lat, lon: item.lon, type: "capital" });
    element.style.left = `${item.x.toFixed(1)}px`;
    element.style.top = `${item.y.toFixed(1)}px`;
    element.style.opacity = item.reveal.toFixed(3);
    element.classList.add("is-visible");
    occupied.push(box);
    used += 1;
  }

  for (let i = used; i < runtime.labels.length; i += 1) {
    runtime.labels[i].classList.remove("is-visible");
    runtime.labels[i].style.opacity = "0";
  }

  if (cityReveal <= 0.02 || runtime.activeCities.length === 0) {
    runtime.cityLabels.forEach((element) => { element.classList.remove("is-visible"); element.style.opacity = "0"; });
    return;
  }

  const cityCandidates = [];
  for (const city of runtime.activeCities) {
    const worldPosition = city.vector.clone().applyMatrix4(globeRoot.matrixWorld);
    const facing = worldPosition.clone().normalize().dot(cameraDirection);
    if (facing < 0.2) continue;
    const projected = worldPosition.clone().project(camera);
    if (!Number.isFinite(projected.x) || !Number.isFinite(projected.y)) continue;
    const x = (projected.x * 0.5 + 0.5) * viewport.x;
    const y = (-projected.y * 0.5 + 0.5) * viewport.y;
    if (x < 74 || x > viewport.x - 74 || y < 38 || y > viewport.y - 52) continue;
    if (x < 300 && y > viewport.y - 250) continue;
    if (x > viewport.x - 270 && y > viewport.y - 200) continue;
    const centerDistance = Math.hypot(x - viewport.x / 2, y - viewport.y / 2);
    cityCandidates.push({
      city,
      x,
      y,
      facing,
      score: facing * 2.4 + Math.log10(city.population + 10) * 0.12 - centerDistance / Math.max(viewport.x, viewport.y) * 0.55,
    });
  }

  cityCandidates.sort((a, b) => b.score - a.score);
  void refreshVisibleCityWeather(cityCandidates.map((item) => item.city));
  let cityUsed = 0;

  for (const item of cityCandidates) {
    if (cityUsed >= Math.min(42, runtime.cityLabels.length)) break;
    const width = 138;
    const height = 18;
    if (coversWeatherPanel(item.x, item.y, width, height)) continue;
    const box = {
      left: item.x - width / 2,
      right: item.x + width / 2,
      top: item.y - height / 2,
      bottom: item.y + height / 2,
    };
    if (occupied.some((other) => !(box.right < other.left || box.left > other.right || box.bottom < other.top || box.top > other.bottom))) continue;

    const element = runtime.cityLabels[cityUsed];
    const weather = runtime.cityWeatherById.get(item.city.id);
    element.className = "world-label city";
    element.innerHTML = cityLabelMarkup(item.city, weather);
    element.dataset.location = JSON.stringify({ name: item.city.name, context: item.city.area || item.city.country, lat: item.city.lat, lon: item.city.lon, type: CITY_TYPE_LABELS[item.city.type] || "location" });
    element.style.left = `${item.x.toFixed(1)}px`;
    element.style.top = `${item.y.toFixed(1)}px`;
    element.style.opacity = cityReveal.toFixed(3);
    element.classList.add("is-visible");
    occupied.push(box);
    cityUsed += 1;
  }

  for (let i = cityUsed; i < runtime.cityLabels.length; i += 1) {
    runtime.cityLabels[i].classList.remove("is-visible");
    runtime.cityLabels[i].style.opacity = "0";
  }
}

function countryLabelMarkup(item) {
  const weather = item.weather;
  const temperature = Number.isFinite(weather?.temperature) ? `${Math.round(weather.temperature)}°` : "--°";
  const icon = weather?.icon || "◌";
  const label = weather?.label || "天气加载中";
  return `<div class="country-label-head"><strong>${escapeHtml(item.text)}</strong><span class="capital-star" aria-hidden="true">★</span></div>`
    + `<div class="country-label-detail"><span class="capital-name">${escapeHtml(item.capital || "")}</span>`
    + `<i class="weather-icon" aria-hidden="true">${icon}</i><b>${temperature}</b><small>${escapeHtml(label)}</small></div>`;
}

function cityLabelMarkup(city, weather) {
  const temperature = Number.isFinite(weather?.temperature) ? `${Math.round(weather.temperature)}°` : "--°";
  const icon = weather?.icon || "◌";
  const type = CITY_TYPE_LABELS[city.type] || "地点";
  return `<span>${escapeHtml(city.name)}</span><small>${escapeHtml(type)}</small><i>${icon}</i><b>${temperature}</b>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeCountryId(id) {
  return String(id ?? "").padStart(3, "0");
}


function onHandResults(results) {
  gestureState.lastResult = performance.now();
  drawHandOverlay(results);

  if (!runtime.firstHandResult) {
    runtime.firstHandResult = true;
    setSystemStatus("active", "手势识别已就绪");
  }

  if (!results.multiHandLandmarks?.length) {
    gestureState.detected = false;
    gestureState.gesture = "idle";
    gestureState.gestureHistory = [];
    gestureState.lastHandCenter = null;
    gestureState.palmScaleSmoothed = null;
    gestureState.approachFrames = 0;
    gestureState.awayFrames = 0;
    gestureState.fistReferenceScale = null;
    gestureState.nonFistFrames = 0;
    gestureState.inward = 0;
    gestureState.outward = 0;
    gestureState.awayVelocity = 0;
    gestureState.fistHold = 0;
    return;
  }

  const landmarks = results.multiHandLandmarks[0];
  const pose = analyzeHandPose(landmarks);
  const palmScale = measurePalmScale(landmarks);
  gestureState.detected = true;
  gestureState.palmScaleSmoothed = gestureState.palmScaleSmoothed === null
    ? palmScale
    : gestureState.palmScaleSmoothed * 0.72 + palmScale * 0.28;
  gestureState.spreadValue = pose.spread;

  const completeOpenPalm = pose.completePalm && pose.spread > 0.58;
  if (completeOpenPalm) calibratePalm(gestureState.palmScaleSmoothed);

  const ratio = gestureState.baselinePalm
    ? gestureState.palmScaleSmoothed / gestureState.baselinePalm
    : 1;

  if (pose.fist) {
    gestureState.nonFistFrames = 0;
    if (gestureState.fistReferenceScale === null) gestureState.fistReferenceScale = gestureState.palmScaleSmoothed;
  } else {
    gestureState.nonFistFrames += 1;
    if (gestureState.nonFistFrames >= 5) gestureState.fistReferenceScale = null;
  }

  const fistDistanceRatio = gestureState.fistReferenceScale
    ? gestureState.palmScaleSmoothed / gestureState.fistReferenceScale
    : 1;
  const movingTowardCamera = completeOpenPalm && ratio > 1.1;
  const movingAwayFromCamera = pose.fist && fistDistanceRatio < 0.975;
  gestureState.approachFrames = movingTowardCamera
    ? Math.min(8, gestureState.approachFrames + 1)
    : Math.max(0, gestureState.approachFrames - 2);
  gestureState.awayFrames = movingAwayFromCamera
    ? Math.min(8, gestureState.awayFrames + 1)
    : Math.max(0, gestureState.awayFrames - 2);

  let candidate = "neutral";
  let inward = 0;
  let outward = 0;
  if (completeOpenPalm && gestureState.approachFrames >= 5) {
    inward = THREE.MathUtils.clamp((ratio - 1.1) / 0.36, 0.04, 1);
    candidate = "approach";
  } else if (pose.fist && gestureState.awayFrames >= 3) {
    outward = THREE.MathUtils.clamp((0.99 - fistDistanceRatio) / 0.18, 0.06, 1);
    candidate = "away";
  } else if (pose.completePalm) {
    candidate = "open";
  }

  const stableGesture = stabilizeGesture(candidate);
  gestureState.gesture = stableGesture;
  gestureState.inward = stableGesture === "approach" ? inward : 0;
  gestureState.outward = stableGesture === "away" ? outward : 0;
  if (stableGesture !== "away") {
    gestureState.fistHold = 0;
    gestureState.awayVelocity *= 0.72;
  }
  if (stableGesture !== "approach") gestureState.zoomVelocity *= 0.72;

  const handCenter = averageLandmark(landmarks, [0, 5, 9, 13, 17]);
  if (gestureState.lastHandCenter && stableGesture !== "approach" && stableGesture !== "away") {
    const deltaX = handCenter.x - gestureState.lastHandCenter.x;
    const deltaY = handCenter.y - gestureState.lastHandCenter.y;
    const panThreshold = runtime.locationLocked ? 0.024 : 0.0034;
    const horizontal = applyDeadZone(deltaX, panThreshold);
    const vertical = applyDeadZone(deltaY, panThreshold);
    if (horizontal !== 0 || vertical !== 0) {
      orbit.targetYaw -= THREE.MathUtils.clamp(horizontal * 8.4, -0.16, 0.16);
      orbit.targetPitch = THREE.MathUtils.clamp(
        orbit.targetPitch + THREE.MathUtils.clamp(vertical * 6.4, -0.13, 0.13),
        -1.08,
        1.08,
      );
      orbit.lastInteraction = performance.now();
    }
  }
  gestureState.lastHandCenter = handCenter;
}

function analyzeHandPose(landmarks) {
  const fingerJoints = [
    [5, 6, 7, 8],
    [9, 10, 11, 12],
    [13, 14, 15, 16],
    [17, 18, 19, 20],
  ];
  const fingerScores = fingerJoints.map(([mcp, pip, dip, tip]) => {
    const pipAngle = jointAngle(landmarks[mcp], landmarks[pip], landmarks[dip]);
    const dipAngle = jointAngle(landmarks[pip], landmarks[dip], landmarks[tip]);
    return (pipAngle * 0.6 + dipAngle * 0.4) / Math.PI;
  });
  const extendedCount = fingerScores.filter((score) => score > 0.72).length;
  const curledCount = fingerScores.filter((score) => score < 0.72).length;
  const averageExtension = fingerScores.reduce((total, score) => total + score, 0) / fingerScores.length;
  const palmCenter = averageLandmark(landmarks, [0, 5, 9, 13, 17]);
  const handScale = Math.max(distance3D(landmarks[0], landmarks[9]), 0.04);
  const averageTipDistance = [4, 8, 12, 16, 20].reduce(
    (total, index) => total + distance3D(landmarks[index], palmCenter),
    0,
  ) / 5 / handScale;
  const curlScore = THREE.MathUtils.clamp((0.9 - averageExtension) / 0.34, 0, 1);
  const compactScore = THREE.MathUtils.clamp((0.92 - averageTipDistance) / 0.34, 0, 1);
  const thumbAngle = jointAngle(landmarks[1], landmarks[2], landmarks[4]) / Math.PI;
  const thumbAbduction = distance3D(landmarks[4], landmarks[17]) / Math.max(distance3D(landmarks[2], landmarks[17]), 0.001);
  const thumbExtended = thumbAngle > 0.66 && thumbAbduction > 1.04;
  const thumbFoldScore = thumbExtended ? 0 : 1;
  const fistScore = curlScore * 0.5 + compactScore * 0.3 + thumbFoldScore * 0.2;

  return {
    extendedCount,
    curledCount,
    thumbExtended,
    fistScore,
    completePalm: extendedCount >= 4 && thumbExtended,
    fist: fistScore > 0.54 || (curledCount >= 3 && extendedCount <= 1 && fistScore > 0.46),
    spread: calculateHandSpread(landmarks),
  };
}

function measurePalmScale(landmarks) {
  return (
    distance3D(landmarks[0], landmarks[9]) +
    distance3D(landmarks[5], landmarks[17]) +
    distance3D(landmarks[0], landmarks[5])
  ) / 3;
}

function calibratePalm(palmSize) {
  if (!Number.isFinite(palmSize) || palmSize < 0.04) return;
  if (gestureState.baselinePalm === null) {
    gestureState.calibration.push(palmSize);
    if (gestureState.calibration.length >= 16) {
      const sorted = [...gestureState.calibration].sort((a, b) => a - b);
      gestureState.baselinePalm = sorted[Math.floor(sorted.length / 2)];
    }
  } else {
    const ratio = palmSize / gestureState.baselinePalm;
    if (ratio > 0.88 && ratio < 1.08) {
      gestureState.baselinePalm += (palmSize - gestureState.baselinePalm) * 0.0015;
    }
  }
}

function calculateHandSpread(landmarks) {
  const palmCenter = averageLandmark(landmarks, [0, 5, 9, 13, 17]);
  const handScale = Math.max(distance3D(landmarks[0], landmarks[9]), 0.04);
  const tipIndices = [8, 12, 16, 20];
  const averageTipDistance = tipIndices.reduce(
    (total, index) => total + distance3D(landmarks[index], palmCenter),
    0,
  ) / tipIndices.length;
  const spatialSpread = THREE.MathUtils.clamp((averageTipDistance / handScale - 0.52) / 0.52, 0, 1);
  const fingerVectors = [[5, 8], [9, 12], [13, 16], [17, 20]].map(([start, end]) => {
    const vector = new THREE.Vector3(
      landmarks[end].x - landmarks[start].x,
      landmarks[end].y - landmarks[start].y,
      landmarks[end].z - landmarks[start].z,
    );
    return vector.lengthSq() > 1e-8 ? vector.normalize() : new THREE.Vector3(0, 1, 0);
  });
  const adjacentAngles = [];
  for (let index = 0; index < fingerVectors.length - 1; index += 1) {
    adjacentAngles.push(angleBetweenVectors(fingerVectors[index], fingerVectors[index + 1]));
  }
  const averageFingerAngle = adjacentAngles.reduce((total, angle) => total + angle, 0) / adjacentAngles.length;
  const angularSpread = THREE.MathUtils.clamp((averageFingerAngle - 0.05) / 0.38, 0, 1);
  const rawSpread = spatialSpread * 0.68 + angularSpread * 0.32;
  return THREE.MathUtils.clamp((rawSpread - 0.08) / 0.4, 0, 1);
}

function averageLandmark(landmarks, indices) {
  const point = indices.reduce((total, index) => {
    total.x += landmarks[index].x;
    total.y += landmarks[index].y;
    total.z += landmarks[index].z;
    return total;
  }, { x: 0, y: 0, z: 0 });
  return { x: point.x / indices.length, y: point.y / indices.length, z: point.z / indices.length };
}

function angleBetweenVectors(a, b) {
  return Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
}

function applyDeadZone(value, threshold) {
  return Math.abs(value) <= threshold ? 0 : value - Math.sign(value) * threshold;
}

function stabilizeGesture(candidate) {
  const history = gestureState.gestureHistory;
  history.push(candidate);
  if (history.length > 5) history.shift();
  const counts = new Map();
  for (const gesture of history) counts.set(gesture, (counts.get(gesture) || 0) + 1);
  const [winner, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] || [candidate, 1];
  return count >= Math.min(3, history.length) ? winner : candidate;
}

function processGestureCamera(delta) {
  if (!gestureState.detected || performance.now() - gestureState.lastResult > 420) {
    gestureState.awayVelocity *= Math.exp(-delta * 4);
    return;
  }

  if (gestureState.gesture === "approach" && gestureState.inward > 0.02) {
    const rate = 0.95 + gestureState.inward * 6.4;
    orbit.targetDistance += (MIN_DISTANCE - orbit.targetDistance) * (1 - Math.exp(-rate * delta));
    orbit.targetDistance = Math.max(MIN_DISTANCE, orbit.targetDistance);
    orbit.lastInteraction = performance.now();
    return;
  }

  if (gestureState.gesture === "away") {
    gestureState.fistHold += delta;
    if (gestureState.outward <= 0.02) {
      gestureState.awayVelocity *= Math.exp(-delta * 4);
      return;
    }
    const pull = Math.max(0.16, gestureState.outward);
    const acceleration = 0.68 + pull * 5.8;
    gestureState.awayVelocity = Math.min(2.9, gestureState.awayVelocity + acceleration * delta);
    orbit.targetDistance += gestureState.awayVelocity * delta * (0.46 + pull * 0.7);
    orbit.targetDistance = Math.min(MAX_DISTANCE, orbit.targetDistance);
    orbit.lastInteraction = performance.now();
    return;
  }

  gestureState.awayVelocity *= Math.exp(-delta * 3.5);
  gestureState.fistHold = 0;
}

function countExtendedFingers(landmarks) {
  const fingerJoints = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
  let count = 0;
  for (const [mcp, pip, tip] of fingerJoints) {
    const angle = jointAngle(landmarks[mcp], landmarks[pip], landmarks[tip]);
    if (angle > 2.34) count += 1;
  }
  return count;
}

function jointAngle(a, b, c) {
  const v1 = new THREE.Vector3(a.x - b.x, a.y - b.y, a.z - b.z);
  const v2 = new THREE.Vector3(c.x - b.x, c.y - b.y, c.z - b.z);
  const denominator = v1.length() * v2.length();
  if (denominator < 1e-6) return 0;
  return Math.acos(THREE.MathUtils.clamp(v1.dot(v2) / denominator, -1, 1));
}

function distance3D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function normalizeAngle(angle) {
  let value = angle;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
}

function drawHandOverlay(results) {
  const width = mediaOverlay.width;
  const height = mediaOverlay.height;
  mediaContext.clearRect(0, 0, width, height);
  if (!results.multiHandLandmarks?.length) return;

  const connections = [
    [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
    [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
  ];

  for (const landmarks of results.multiHandLandmarks) {
    const pose = analyzeHandPose(landmarks);
    const openPalm = pose.completePalm && pose.spread > 0.58;
    const nearFist = !pose.fist && pose.fistScore > 0.5;
    const color = openPalm ? "#ffd45f" : pose.fist ? "#ff7d6e" : nearFist ? "#ffb35c" : "#5ce8ff";
    const label = openPalm ? "OPEN PALM" : pose.fist ? "CLOSED FIST" : nearFist ? "CLOSE FIST" : "MOVE GLOBE";

    drawCompleteHand(landmarks, color, width, height);

    mediaContext.save();
    mediaContext.lineWidth = openPalm || pose.fist ? 2.2 : 1.7;
    mediaContext.strokeStyle = "#efffff";
    mediaContext.globalAlpha = 0.9;
    mediaContext.shadowColor = color;
    mediaContext.shadowBlur = 8;
    mediaContext.lineCap = "round";
    mediaContext.lineJoin = "round";
    mediaContext.beginPath();
    for (const [startIndex, endIndex] of connections) {
      mediaContext.moveTo(landmarks[startIndex].x * width, landmarks[startIndex].y * height);
      mediaContext.lineTo(landmarks[endIndex].x * width, landmarks[endIndex].y * height);
    }
    mediaContext.stroke();

    mediaContext.fillStyle = "#ffffff";
    mediaContext.shadowColor = color;
    mediaContext.shadowBlur = 7;
    for (const point of landmarks) {
      mediaContext.beginPath();
      mediaContext.arc(point.x * width, point.y * height, 2.15, 0, Math.PI * 2);
      mediaContext.fill();
    }

    mediaContext.shadowBlur = 0;
    mediaContext.globalAlpha = 0.9;
    mediaContext.fillStyle = "rgba(3, 10, 20, 0.72)";
    mediaContext.fillRect(7, 6, mediaContext.measureText(label).width + 31, 18);
    mediaContext.fillStyle = color;
    mediaContext.font = "700 9px Consolas, monospace";
    mediaContext.fillText(label, 12, 18);
    mediaContext.restore();
  }
}

function drawCompleteHand(landmarks, color, width, height) {
  const point = (index) => ({
    x: landmarks[index].x * width,
    y: landmarks[index].y * height,
  });

  mediaContext.save();
  mediaContext.globalCompositeOperation = "screen";
  mediaContext.lineCap = "round";
  mediaContext.lineJoin = "round";

  mediaContext.beginPath();
  const palmIndices = [0, 1, 2, 5, 9, 13, 17];
  palmIndices.forEach((index, position) => {
    const current = point(index);
    if (position === 0) mediaContext.moveTo(current.x, current.y);
    else mediaContext.lineTo(current.x, current.y);
  });
  mediaContext.closePath();
  mediaContext.fillStyle = color;
  mediaContext.globalAlpha = 0.16;
  mediaContext.fill();
  mediaContext.globalAlpha = 0.38;
  mediaContext.lineWidth = 1.2;
  mediaContext.strokeStyle = color;
  mediaContext.stroke();

  const wrist = point(0);
  const middleMcp = point(9);
  const palmWidth = Math.hypot(point(5).x - point(17).x, point(5).y - point(17).y);
  const palmLength = Math.hypot(wrist.x - middleMcp.x, wrist.y - middleMcp.y);
  const palmAngle = Math.atan2(middleMcp.y - wrist.y, middleMcp.x - wrist.x) - Math.PI / 2;
  const palmCenterX = (wrist.x + middleMcp.x + point(5).x + point(17).x) / 4;
  const palmCenterY = (wrist.y + middleMcp.y + point(5).y + point(17).y) / 4;

  mediaContext.save();
  mediaContext.translate(palmCenterX, palmCenterY);
  mediaContext.rotate(palmAngle);
  mediaContext.beginPath();
  mediaContext.ellipse(0, 0, Math.max(12, palmWidth * 0.48), Math.max(14, palmLength * 0.56), 0, 0, Math.PI * 2);
  mediaContext.globalAlpha = 0.2;
  mediaContext.fillStyle = color;
  mediaContext.fill();
  mediaContext.globalAlpha = 0.44;
  mediaContext.lineWidth = 1.4;
  mediaContext.strokeStyle = color;
  mediaContext.stroke();
  mediaContext.restore();

  const fingerChains = [
    { indices: [1, 2, 3, 4], width: 17 },
    { indices: [5, 6, 7, 8], width: 13 },
    { indices: [9, 10, 11, 12], width: 13 },
    { indices: [13, 14, 15, 16], width: 12 },
    { indices: [17, 18, 19, 20], width: 10 },
  ];

  for (const finger of fingerChains) {
    mediaContext.beginPath();
    finger.indices.forEach((index, position) => {
      const current = point(index);
      if (position === 0) mediaContext.moveTo(current.x, current.y);
      else mediaContext.lineTo(current.x, current.y);
    });
    mediaContext.strokeStyle = color;
    mediaContext.globalAlpha = 0.14;
    mediaContext.lineWidth = finger.width * 1.75;
    mediaContext.stroke();
    mediaContext.globalAlpha = 0.3;
    mediaContext.lineWidth = finger.width;
    mediaContext.stroke();
    mediaContext.globalAlpha = 0.72;
    mediaContext.lineWidth = Math.max(2.2, finger.width * 0.28);
    mediaContext.strokeStyle = "#eaffff";
    mediaContext.stroke();
  }

  mediaContext.restore();
}

function bindControls() {
  let pointerId = null;
  let previousX = 0;
  let previousY = 0;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerMoved = false;

  canvas.addEventListener("pointerdown", (event) => {
    pointerId = event.pointerId;
    pointerStartX = event.clientX;
    pointerStartY = event.clientY;
    previousX = event.clientX;
    previousY = event.clientY;
    pointerMoved = false;
    canvas.setPointerCapture(pointerId);
    canvas.classList.add("dragging");
  });

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointerId) return;
    const deltaX = event.clientX - previousX;
    const deltaY = event.clientY - previousY;
    previousX = event.clientX;
    previousY = event.clientY;
    if (Math.hypot(event.clientX - pointerStartX, event.clientY - pointerStartY) > 6) pointerMoved = true;
    orbit.targetYaw -= deltaX * 0.006;
    orbit.targetPitch = THREE.MathUtils.clamp(orbit.targetPitch + deltaY * 0.0045, -1.1, 1.1);
    orbit.lastInteraction = performance.now();
  });

  const releasePointer = (event) => {
    if (event.pointerId !== pointerId) return;
    canvas.releasePointerCapture(pointerId);
    pointerId = null;
    canvas.classList.remove("dragging");
    if (!pointerMoved) handleGlobeClick(event);
  };
  canvas.addEventListener("pointerup", releasePointer);
  canvas.addEventListener("pointercancel", releasePointer);

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    orbit.targetDistance = THREE.MathUtils.clamp(
      orbit.targetDistance * Math.exp(event.deltaY * 0.0011),
      MIN_DISTANCE,
      MAX_DISTANCE,
    );
    orbit.lastInteraction = performance.now();
  }, { passive: false });

  labelLayer.addEventListener("click", (event) => {
    const label = event.target.closest(".world-label");
    if (!label?.dataset.location) return;
    try {
      activateGlobeLocation(JSON.parse(label.dataset.location));
    } catch (error) {
      console.error(error);
    }
  });

  window.addEventListener("resize", resize);
  resize();
}

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, runtime.closeQuality ? 1.35 : 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  updatePointScale();
}

function updatePointScale() {
  const size = renderer.getSize(new THREE.Vector2());
  const height = size.y * renderer.getPixelRatio();
  const scale = (height * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  scene.traverse((object) => {
    if (object.isPoints && object.material?.uniforms?.uScale) {
      object.material.uniforms.uScale.value = scale;
      if (object.material.uniforms.uMaxSize) object.material.uniforms.uMaxSize.value = runtime.closeQuality ? 12 : 20;
    }
  });
}

function createGlowMaterial({ opacity = 1, softness = 0.5 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uScale: { value: 800 },
      uOpacity: { value: opacity },
      uSoftness: { value: softness },
      uMaxSize: { value: 20 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aBrightness;
      uniform float uScale;
      uniform float uMaxSize;
      varying vec3 vColor;
      varying float vBrightness;
      void main() {
        vColor = aColor;
        vBrightness = aBrightness;
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uScale / max(1.0, -viewPosition.z), 1.0, uMaxSize);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uSoftness;
      varying vec3 vColor;
      varying float vBrightness;
      void main() {
        vec2 centered = gl_PointCoord - vec2(0.5);
        float distanceToCenter = length(centered);
        float core = smoothstep(0.5, 0.08, distanceToCenter);
        float halo = smoothstep(0.5, 0.0, distanceToCenter);
        float alpha = (core * 0.78 + halo * 0.28) * vBrightness * uOpacity;
        alpha *= mix(1.0, 0.82, uSoftness);
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

function updateRenderQuality() {
  const closeQuality = orbit.distance < 8.2;
  if (closeQuality === runtime.closeQuality) return;
  runtime.closeQuality = closeQuality;
  renderer.setPixelRatio(Math.min(devicePixelRatio, closeQuality ? 1.35 : 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  ringRoot.visible = !closeQuality;
  updatePointScale();
}

function updateCamera(delta) {
  const now = performance.now();
  const handActive = gestureState.detected && now - gestureState.lastResult < 420;
  if (!handActive && now - orbit.lastInteraction > 2800) orbit.targetYaw += delta * 0.035;

  orbit.targetPitch = THREE.MathUtils.clamp(orbit.targetPitch, -1.08, 1.08);
  orbit.targetDistance = THREE.MathUtils.clamp(orbit.targetDistance, MIN_DISTANCE, MAX_DISTANCE);
  processGestureCamera(delta);

  const positionDamping = 1 - Math.exp(-delta * 6.5);
  const angleDamping = 1 - Math.exp(-delta * 7.2);
  orbit.distance += (orbit.targetDistance - orbit.distance) * positionDamping;
  orbit.yaw += angleDifference(orbit.targetYaw, orbit.yaw) * angleDamping;
  orbit.pitch += (orbit.targetPitch - orbit.pitch) * angleDamping;

  const cosPitch = Math.cos(orbit.pitch);
  camera.position.set(
    Math.sin(orbit.yaw) * cosPitch * orbit.distance,
    Math.sin(orbit.pitch) * orbit.distance,
    Math.cos(orbit.yaw) * cosPitch * orbit.distance,
  );
  camera.lookAt(0, 0, 0);
}

function angleDifference(target, current) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

function updateTelemetry() {
  distanceValue.textContent = orbit.distance.toFixed(1);
  const normalized = THREE.MathUtils.clamp((orbit.distance - MIN_DISTANCE) / (MAX_DISTANCE - MIN_DISTANCE), 0, 1);
  distanceBar.style.width = `${Math.round((1 - normalized) * 100)}%`;
  yawValue.textContent = `${Math.round(THREE.MathUtils.radToDeg(orbit.yaw) % 360)}°`;
  pitchValue.textContent = `${Math.round(THREE.MathUtils.radToDeg(orbit.pitch))}°`;

  if (gestureState.available && !runtime.handsStarted) {
    gestureLabel.textContent = "MediaPipe 已就绪";
    gestureHint.textContent = "点击启用手势探索";
  }

  if (!gestureState.detected || performance.now() - gestureState.lastResult > 420) {
    if (runtime.handsStarted) {
      gestureGlyph.textContent = "◇";
      gestureLabel.textContent = "等待完整手掌";
      gestureHint.textContent = "请让五指出现在取景框中";
    }
    return;
  }

  if (gestureState.gesture === "approach") {
    gestureGlyph.textContent = "↗";
    gestureLabel.textContent = "加速靠近";
    gestureHint.textContent = "速度先快后慢 · 接近最小距离";
  } else if (gestureState.gesture === "away") {
    gestureGlyph.textContent = "●";
    gestureLabel.textContent = "握拳拉远";
    gestureHint.textContent = "速度先慢后快";
  } else if (gestureState.gesture === "open") {
    gestureGlyph.textContent = "✋";
    gestureLabel.textContent = "五指张开";
    gestureHint.textContent = "五指完全分开并持续靠近镜头";
  } else {
    gestureGlyph.textContent = "✦";
    gestureLabel.textContent = "完整手掌";
    gestureHint.textContent = "移动手掌即可大幅翻动，无需旋转手掌";
  }
}

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  updateCamera(delta);
  updateRenderQuality();
  if (!gestureState.detected && !runtime.locationLocked && performance.now() > runtime.searchFocusUntil) globeRoot.rotation.y += delta * 0.018;
  if (!runtime.locationLocked) {
    starFieldRoot.rotation.y += delta * 0.0025;
    ringRoot.rotation.z += delta * 0.008;
    ringRoot.children.forEach((child, index) => {
      if (child.isPoints) child.rotation.y += delta * (index === 0 ? 0.018 : -0.012);
    });
  }

  const pulse = 0.92 + Math.sin(elapsed * 1.2) * 0.08;
  ringRoot.scale.setScalar(pulse);
  if (runtime.capitalPoints) runtime.capitalPoints.material.uniforms.uTime.value = elapsed;
  if (runtime.searchMarker?.visible) {
    const markerScale = 0.62 * (0.92 + Math.sin(elapsed * 4.2) * 0.12);
    runtime.searchMarker.scale.setScalar(markerScale);
  }
  updateSeasonBadge();
  if (orbit.distance <= 6.95) {
    if (!runtime.cityIndexReady && !runtime.cityIndexLoading) {
      void loadCityIndex().then(updateCityRegion).catch(console.error);
    } else if (runtime.cityIndexReady) {
      updateCityRegion();
    }
  }
  updateWorldLabels();
  updateTelemetry();
  renderer.render(scene, camera);
}

function setDataState(type, message) {
  dataState.classList.toggle("is-ready", type === "ready");
  dataState.classList.toggle("is-error", type === "error");
  dataStateText.textContent = message;
  if (type === "ready") startButton.disabled = false;
}

function smoothstep(edge0, edge1, value) {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}































