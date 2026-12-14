import {
  a as ReactBase,
  ob as JsxBase,
  Ib as Modal,
  pb as Button,
  Ab as Input,
  Cb as Select,
  zb as Field,
  Kb as toast,
  bb as CameraIcon,
  ta as GalleryIcon,
  B as SparklesIcon
} from "./chunk-FOKMDN4Z.js";
import {
  d as getAll,
  e as getOne,
  g as putOne,
  o as makeUid,
  P as normalizeText,
  U as GROUPS,
  V as GROUP_LABELS,
  W as EQUIPMENT,
  X as MOVEMENTS
} from "./chunk-V2ZRL3F4.js";
import { i as getSettings, l as getSecret } from "./chunk-O53C6L6P.js";
import {
  e as resizeImage,
  f as DEFAULT_GEMINI_MODEL,
  j as chatGemini
} from "./chunk-5WJLJ7XD.js";
import { c as interop } from "./chunk-4BOBZ47E.js";

const React = interop(ReactBase(), 1);
const jsxRuntime = interop(JsxBase(), 1);
const h = jsxRuntime.jsx;
const hs = jsxRuntime.jsxs;
const Fragment = jsxRuntime.Fragment;

const GROUP_KEYS = GROUPS.map((g) => g.key);

function cleanText(value, max = 300) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanList(value, maxItems = 8, maxLength = 220) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    const text = cleanText(item, maxLength);
    if (text && !out.includes(text)) out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function slugify(value) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "maquina";
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("No se pudo leer la foto."));
    reader.readAsDataURL(blob);
  });
}

function parseJson(text) {
  const raw = String(text || "").replace(/```json|```/gi, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("La IA no devolvió la información en un formato válido. Prueba otra foto más clara.");
  return JSON.parse(raw.slice(start, end + 1));
}

function normalizeResult(raw) {
  const group = GROUP_KEYS.includes(raw?.grupo) ? raw.grupo : "completo";
  const equipment = cleanList(raw?.equipamiento, 4, 40).filter((x) => EQUIPMENT.includes(x));
  const movement = MOVEMENTS.includes(raw?.movimiento) ? raw.movimiento : "";
  const sets = Math.min(6, Math.max(1, Math.round(Number(raw?.series) || 3)));
  const rest = Math.min(300, Math.max(30, Math.round(Number(raw?.descansoSeg) || 90)));
  return {
    esMaquina: raw?.esMaquina !== false,
    nombre: cleanText(raw?.nombre, 90),
    grupo: group,
    equipamiento: equipment.length ? equipment : ["Máquina"],
    movimiento: movement,
    musculosSecundarios: cleanList(raw?.musculosSecundarios, 8, 60),
    aliases: cleanList(raw?.aliases, 8, 70),
    posicionInicial: cleanText(raw?.posicionInicial, 500),
    pasos: cleanList(raw?.pasos, 8, 260),
    respiracion: cleanText(raw?.respiracion, 300),
    recorrido: cleanText(raw?.recorrido, 300),
    errores: cleanList(raw?.errores, 6, 220),
    consejos: cleanList(raw?.consejos, 6, 220),
    seguridad: cleanList(raw?.seguridad, 6, 220),
    series: sets,
    repeticiones: cleanText(raw?.repeticiones, 30) || "10-12",
    descansoSeg: rest,
    confianza: ["alta", "media", "baja"].includes(raw?.confianza) ? raw.confianza : "media",
    observaciones: cleanText(raw?.observaciones, 500)
  };
}

function fillIfEmpty(target, key, value) {
  const current = target[key];
  if ((current == null || current === "" || (Array.isArray(current) && current.length === 0)) && value != null && value !== "" && !(Array.isArray(value) && value.length === 0)) {
    target[key] = value;
  }
}

async function buildAndSaveExercise({ result, name, group, image }) {
  const all = await getAll("exercises");
  const wanted = new Set([name, result.nombre, ...result.aliases].map((x) => normalizeText(x)).filter(Boolean));
  const match = all.find((ex) => [ex.name, ...(ex.aliases || [])].some((x) => wanted.has(normalizeText(x))));
  const now = new Date().toISOString();
  const sameGroupIds = all.filter((ex) => ex.group === group && ex.id !== match?.id).slice(0, 6).map((ex) => ex.id);

  if (match) {
    const updated = { ...match, image, updatedAt: now };
    updated.aliases = [...new Set([...(match.aliases || []), result.nombre, ...result.aliases].filter((x) => x && normalizeText(x) !== normalizeText(match.name)))].slice(0, 12);
    fillIfEmpty(updated, "equipment", result.equipamiento);
    fillIfEmpty(updated, "movement", result.movimiento);
    fillIfEmpty(updated, "secondary", result.musculosSecundarios);
    fillIfEmpty(updated, "start", result.posicionInicial);
    fillIfEmpty(updated, "steps", result.pasos);
    fillIfEmpty(updated, "breathing", result.respiracion);
    fillIfEmpty(updated, "rom", result.recorrido);
    fillIfEmpty(updated, "mistakes", result.errores);
    fillIfEmpty(updated, "tips", result.consejos);
    fillIfEmpty(updated, "safety", result.seguridad);
    fillIfEmpty(updated, "alternatives", sameGroupIds);
    await putOne("exercises", updated);
    return updated;
  }

  const exercise = {
    id: `u-${slugify(name)}-${String(makeUid()).slice(0, 8)}`,
    name,
    aliases: [...new Set([result.nombre, ...result.aliases].filter((x) => x && normalizeText(x) !== normalizeText(name)))].slice(0, 12),
    group,
    equipment: result.equipamiento,
    movement: result.movimiento,
    secondary: result.musculosSecundarios,
    image,
    video: null,
    altVideos: [],
    start: result.posicionInicial,
    steps: result.pasos,
    breathing: result.respiracion,
    rom: result.recorrido,
    mistakes: result.errores,
    tips: result.consejos,
    safety: result.seguridad,
    sets: result.series,
    reps: result.repeticiones,
    rest: result.descansoSeg,
    defaultWeightKg: null,
    alternatives: sameGroupIds,
    custom: true,
    createdAt: now,
    updatedAt: now
  };
  await putOne("exercises", exercise);
  return exercise;
}

export function FotoMaquinaIA({
  currentExerciseId,
  currentName,
  onReplaced,
  triggerLabel = "Foto máquina IA",
  triggerSize = "sm",
  triggerVariant = "primary",
  triggerFull = false,
  triggerClassName = ""
}) {
  const [open, setOpen] = React.useState(false);
  const [photo, setPhoto] = React.useState(null);
  const [busy, setBusy] = React.useState("");
  const [error, setError] = React.useState("");
  const [needsKey, setNeedsKey] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const [editedName, setEditedName] = React.useState("");
  const [editedGroup, setEditedGroup] = React.useState("completo");
  const cameraRef = React.useRef(null);
  const galleryRef = React.useRef(null);

  function reset() {
    setPhoto(null);
    setBusy("");
    setError("");
    setNeedsKey(false);
    setResult(null);
    setEditedName("");
    setEditedGroup("completo");
  }

  function close() {
    if (busy) return;
    setOpen(false);
    reset();
  }

  async function chooseFile(file) {
    if (!file) return;
    setError("");
    setNeedsKey(false);
    setResult(null);
    if (!String(file.type || "").startsWith("image/")) {
      setError("El archivo elegido no es una imagen.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("La foto pesa más de 25 MB. Elige otra más ligera.");
      return;
    }
    setBusy("preparando");
    try {
      const resized = await resizeImage(file, 1280, 0.82);
      const dataUrl = await blobToDataUrl(resized.blob);
      const base64 = dataUrl.split(",")[1] || "";
      if (!base64) throw new Error("No se pudo preparar la foto.");
      setPhoto({ dataUrl, base64, mime: resized.blob.type || "image/jpeg" });
    } catch (e) {
      setError(e?.message || "No se pudo leer la foto. Prueba con otra imagen JPG.");
    } finally {
      setBusy("");
    }
  }

  async function analyze() {
    if (!photo || busy) return;
    setError("");
    setNeedsKey(false);
    setBusy("analizando");
    try {
      const [key, settings] = await Promise.all([getSecret("gemini"), getSettings()]);
      if (!key) {
        setNeedsKey(true);
        throw new Error("Para analizar la máquina necesitas tu clave gratuita de Gemini. Está en Ajustes → Foto de comida con IA; es la misma clave para esta función.");
      }
      const system = [
        "Eres un entrenador personal experto en máquinas de gimnasio.",
        "Analiza la foto y responde SOLO con un objeto JSON válido, sin markdown ni texto fuera del JSON.",
        "Identifica la máquina y el ejercicio principal que se hace en ella. Escribe todo en español sencillo.",
        "No inventes marca ni modelo si no se leen claramente. Si la foto no muestra una máquina o ejercicio de gimnasio, pon esMaquina=false y explica el motivo en observaciones.",
        "Ignora la identidad de cualquier persona que salga en la foto.",
        "La técnica debe ser general y segura, sin diagnósticos médicos ni pesos recomendados."
      ].join(" ");
      const prompt = `Ejercicio actual que se quiere sustituir: «${currentName || "sin nombre"}».

Devuelve exactamente estas claves:
{
  "esMaquina": true,
  "nombre": "nombre claro del ejercicio en español, incluyendo el tipo de máquina si ayuda",
  "grupo": "una de: ${GROUP_KEYS.join(", ")}",
  "equipamiento": ["una o varias de: ${EQUIPMENT.join(", ")}"],
  "movimiento": "una de: ${MOVEMENTS.join(", ")}",
  "musculosSecundarios": ["músculos secundarios"],
  "aliases": ["otros nombres habituales del ejercicio o la máquina"],
  "posicionInicial": "cómo colocarse y ajustar la máquina",
  "pasos": ["paso 1", "paso 2", "paso 3", "paso 4"],
  "respiracion": "cuándo inspirar y espirar",
  "recorrido": "recorrido seguro del movimiento",
  "errores": ["error frecuente"],
  "consejos": ["consejo práctico"],
  "seguridad": ["precaución importante"],
  "series": 3,
  "repeticiones": "10-12",
  "descansoSeg": 90,
  "confianza": "alta, media o baja",
  "observaciones": "qué se ve en la foto y cualquier duda de identificación"
}`;
      const response = await chatGemini(key, settings?.geminiModel || DEFAULT_GEMINI_MODEL, system, [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inline_data: { mime_type: photo.mime, data: photo.base64 } }
          ]
        }
      ]);
      const parsed = normalizeResult(parseJson(response?.text));
      if (!parsed.esMaquina || !parsed.nombre) {
        throw new Error(parsed.observaciones || "La IA no ha reconocido una máquina de gimnasio en esa foto. Haz otra foto de frente, con toda la máquina visible.");
      }
      setResult(parsed);
      setEditedName(parsed.nombre);
      setEditedGroup(parsed.grupo);
    } catch (e) {
      setError(e?.message || "No se pudo analizar la foto.");
    } finally {
      setBusy("");
    }
  }

  async function useMachine() {
    if (!photo || !result || busy) return;
    const name = cleanText(editedName, 90);
    if (!name) {
      setError("Pon un nombre al ejercicio antes de usarlo.");
      return;
    }
    setError("");
    setBusy("guardando");
    try {
      const exercise = await buildAndSaveExercise({ result, name, group: editedGroup, image: photo.dataUrl });
      await onReplaced?.(exercise, { result, photoSavedOnly: false });
      toast(`Máquina sustituida por «${exercise.name}» y guardada en Ejercicios`);
      setOpen(false);
      reset();
    } catch (e) {
      setError(e?.message || "No se pudo guardar la máquina.");
    } finally {
      setBusy("");
    }
  }

  async function savePhotoOnly() {
    if (!photo || busy || !currentExerciseId) return;
    setError("");
    setBusy("guardando");
    try {
      const current = await getOne("exercises", currentExerciseId);
      if (!current) throw new Error("No encuentro el ejercicio actual para guardar la foto.");
      const updated = { ...current, image: photo.dataUrl, updatedAt: new Date().toISOString() };
      await putOne("exercises", updated);
      await onReplaced?.(updated, { result: null, photoSavedOnly: true });
      toast("Foto guardada en el ejercicio actual");
      setOpen(false);
      reset();
    } catch (e) {
      setError(e?.message || "No se pudo guardar la foto.");
    } finally {
      setBusy("");
    }
  }

  const footer = result
    ? hs(Fragment, {
        children: [
          h(Button, { variant: "ghost", disabled: !!busy, onClick: close, children: "Cancelar" }),
          h(Button, {
            variant: "secondary",
            disabled: !!busy,
            onClick: () => { setResult(null); setError(""); },
            children: "Otra foto"
          }),
          h(Button, {
            size: "lg",
            icon: SparklesIcon,
            loading: busy === "guardando",
            disabled: !!busy,
            onClick: useMachine,
            children: "Usar esta máquina y sustituir"
          })
        ]
      })
    : hs(Fragment, {
        children: [
          h(Button, { variant: "ghost", disabled: !!busy, onClick: close, children: "Cancelar" }),
          photo && h(Button, {
            variant: "secondary",
            disabled: !!busy,
            onClick: savePhotoOnly,
            children: "Solo guardar la foto"
          }),
          h(Button, {
            size: "lg",
            icon: SparklesIcon,
            loading: busy === "analizando" || busy === "preparando",
            disabled: !photo || !!busy,
            onClick: analyze,
            children: busy === "analizando" ? "Analizando con IA…" : "Analizar con IA"
          })
        ]
      });

  return hs(Fragment, {
    children: [
      h(Button, {
        size: triggerSize,
        variant: triggerVariant,
        full: triggerFull,
        icon: CameraIcon,
        className: triggerClassName,
        onClick: () => { reset(); setOpen(true); },
        children: triggerLabel
      }),
      h("input", {
        ref: cameraRef,
        type: "file",
        accept: "image/*",
        capture: "environment",
        className: "hidden",
        onChange: (e) => { chooseFile(e.target.files?.[0]); e.target.value = ""; }
      }),
      h("input", {
        ref: galleryRef,
        type: "file",
        accept: "image/*",
        className: "hidden",
        onChange: (e) => { chooseFile(e.target.files?.[0]); e.target.value = ""; }
      }),
      h(Modal, {
        open,
        onClose: close,
        title: "Foto de la máquina con IA",
        wide: true,
        footer,
        children: hs("div", {
          className: "space-y-4",
          children: [
            hs("div", {
              className: "rounded-2xl bg-zinc-100 p-3 text-sm dark:bg-zinc-800/60",
              children: [
                hs("p", { children: ["Sustituirá a ", h("strong", { children: currentName || "este ejercicio" }), " en Entreno."] }),
                h("p", {
                  className: "mt-1 text-zinc-500",
                  children: "Haz una foto de frente con toda la máquina visible. Al pulsar «Analizar con IA», solo esa foto se envía a Google Gemini; después podrás revisar el resultado antes de sustituirla."
                })
              ]
            }),
            photo
              ? h("img", {
                  src: photo.dataUrl,
                  alt: "Foto de la máquina elegida",
                  className: "max-h-80 w-full rounded-2xl object-contain bg-zinc-100 dark:bg-zinc-800"
                })
              : h("div", {
                  className: "flex min-h-40 items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 p-6 text-center text-sm font-semibold text-zinc-500 dark:border-zinc-700",
                  children: "Todavía no has elegido la foto de la máquina"
                }),
            hs("div", {
              className: "grid grid-cols-2 gap-2",
              children: [
                h(Button, {
                  size: "lg",
                  variant: "secondary",
                  icon: CameraIcon,
                  disabled: !!busy,
                  onClick: () => cameraRef.current?.click(),
                  children: photo ? "Repetir con cámara" : "Cámara"
                }),
                h(Button, {
                  size: "lg",
                  variant: "secondary",
                  icon: GalleryIcon,
                  disabled: !!busy,
                  onClick: () => galleryRef.current?.click(),
                  children: photo ? "Elegir otra" : "Galería"
                })
              ]
            }),
            busy === "preparando" && h("p", { className: "text-sm font-semibold", children: "Preparando la foto…" }),
            busy === "analizando" && h("p", { className: "text-sm font-semibold", children: "La IA está mirando la máquina y preparando la ficha…" }),
            error && hs("div", {
              className: "rounded-2xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200",
              children: [
                h("p", { children: error }),
                needsKey && h(Button, {
                  className: "mt-3",
                  size: "sm",
                  variant: "secondary",
                  onClick: () => { window.location.hash = "#/ajustes/ia"; },
                  children: "Ir a Ajustes → Foto de comida con IA"
                })
              ]
            }),
            result && hs("div", {
              className: "space-y-4 rounded-2xl border border-brand-500/40 bg-brand-50 p-3 dark:bg-brand-500/10",
              children: [
                hs("div", {
                  children: [
                    h("p", { className: "text-xs font-bold uppercase tracking-wide text-brand-600 dark:text-brand-400", children: `Resultado de la IA · confianza ${result.confianza}` }),
                    result.observaciones && h("p", { className: "mt-1 text-sm text-zinc-600 dark:text-zinc-300", children: result.observaciones })
                  ]
                }),
                h(Field, {
                  label: "Nombre del ejercicio",
                  children: h(Input, { value: editedName, onChange: (e) => setEditedName(e.target.value) })
                }),
                h(Field, {
                  label: "Grupo muscular (así se organizará en Ejercicios)",
                  children: h(Select, {
                    value: editedGroup,
                    onChange: (e) => setEditedGroup(e.target.value),
                    children: GROUPS.map((g) => h("option", { value: g.key, children: g.label }, g.key))
                  })
                }),
                hs("div", {
                  className: "grid grid-cols-1 gap-2 text-sm sm:grid-cols-2",
                  children: [
                    hs("p", { children: [h("strong", { children: "Grupo: " }), GROUP_LABELS[editedGroup] || editedGroup] }),
                    hs("p", { children: [h("strong", { children: "Material: " }), result.equipamiento.join(", ")] }),
                    result.movimiento && hs("p", { children: [h("strong", { children: "Movimiento: " }), result.movimiento] }),
                    result.musculosSecundarios.length > 0 && hs("p", { children: [h("strong", { children: "También trabaja: " }), result.musculosSecundarios.join(", ")] }),
                    hs("p", { children: [h("strong", { children: "Orientación: " }), `${result.series} series × ${result.repeticiones} · descanso ${result.descansoSeg} s`] })
                  ]
                }),
                result.posicionInicial && hs("div", {
                  children: [
                    h("p", { className: "font-bold", children: "Posición inicial y ajuste" }),
                    h("p", { className: "text-sm text-zinc-700 dark:text-zinc-300", children: result.posicionInicial })
                  ]
                }),
                result.pasos.length > 0 && hs("div", {
                  children: [
                    h("p", { className: "font-bold", children: "Cómo se hace" }),
                    h("ol", {
                      className: "list-decimal space-y-1 pl-5 text-sm text-zinc-700 dark:text-zinc-300",
                      children: result.pasos.map((step, i) => h("li", { children: step }, i))
                    })
                  ]
                }),
                (result.errores.length > 0 || result.consejos.length > 0 || result.seguridad.length > 0) && hs("details", {
                  className: "rounded-xl bg-white/70 p-3 text-sm dark:bg-zinc-900/50",
                  children: [
                    h("summary", { className: "cursor-pointer font-bold", children: "Errores, consejos y seguridad" }),
                    result.errores.length > 0 && hs("div", { className: "mt-2", children: [h("p", { className: "font-semibold", children: "Evita" }), h("ul", { className: "list-disc pl-5", children: result.errores.map((x, i) => h("li", { children: x }, i)) })] }),
                    result.consejos.length > 0 && hs("div", { className: "mt-2", children: [h("p", { className: "font-semibold", children: "Consejos" }), h("ul", { className: "list-disc pl-5", children: result.consejos.map((x, i) => h("li", { children: x }, i)) })] }),
                    result.seguridad.length > 0 && hs("div", { className: "mt-2", children: [h("p", { className: "font-semibold", children: "Seguridad" }), h("ul", { className: "list-disc pl-5", children: result.seguridad.map((x, i) => h("li", { children: x }, i)) })] })
                  ]
                }),
                h("p", {
                  className: "text-sm font-semibold",
                  children: "Al pulsar «Usar esta máquina y sustituir», se guardará con su foto e información en Ejercicios, organizada por grupo muscular, y ocupará el lugar de la máquina anterior en Entreno."
                })
              ]
            })
          ]
        })
      })
    ]
  });
}
