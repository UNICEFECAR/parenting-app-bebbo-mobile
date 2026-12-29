import {validateBackupMeasurementValue} from './backupFormat';
import {normaliseTaxonomyContent, validateGrowthReferenceContent} from './taxonomyRecovery';
import type {CatalogueIdentity} from './catalogueIdentity';
import {diagnosticError} from './diagnostics';
import {localisedDigits} from './localisedDigits';
import { CHILDREN_PATH } from "@app-types/types";
import { DateTime } from "luxon";
import { Platform } from "react-native";
import { store } from "../../App";
import * as RNFS from "@dr.pogodin/react-native-fs";
import { requestNotifications } from "react-native-permissions";
import {ObjectSchema} from 'realm';
import { v4 as uuidv4 } from "uuid";
import { appConfig, taxonomydata, standardDevData } from "../instances";
import { dataRealmCommon } from "../database/dbquery/dataRealmCommon";
import {ActivitiesEntitySchema} from '../database/schema/ActivitiesSchema';
import {
  ArticleEntity,
  ArticleEntitySchema,
} from "../database/schema/ArticleSchema";
import {BasicPagesSchema} from '../database/schema/BasicPagesSchema';
import {ChildDevelopmentSchema} from '../database/schema/ChildDevelopmentSchema';
import {ChildGrowthSchema} from '../database/schema/ChildGrowthSchema';
import {DailyHomeMessagesSchema} from '../database/schema/DailyHomeMessagesSchema';
import {FAQsSchema} from '../database/schema/FAQsSchema';
import {HealthCheckUpsSchema} from '../database/schema/HealthCheckUpsSchema';
import {MilestonesSchema} from '../database/schema/MilestonesSchema';
import { StandardDevWeightForHeightSchema } from "../database/schema/StandardDevWeightForHeightSchema";
import {SurveysSchema} from '../database/schema/SurveysSchema';
import {TaxonomySchema} from '../database/schema/TaxonomySchema';
import {VaccinationSchema} from '../database/schema/VaccinationSchema';
import {VideoArticleEntitySchema} from '../database/schema/VideoArticleSchema';
import { isFutureDate } from "./childCRUD";
import LocalNotifications from "./LocalNotifications";
import moment from "moment";
import {CountrySchema} from '../database/schema/CountrySchema';
import { apiUrlDevelop } from "react-native-dotenv";

const requestNotificationPermission = async (): Promise<any> => {
  const status = await requestNotifications([]);
  console.log(status, "..status..");
};
const flavor = process.env.FLAVOR || "bebbo";
export const notiPermissionUtil = async (): Promise<any> => {
  setTimeout(() => {
    if (Platform.OS == "android") {
      requestNotificationPermission();
    } else {
      LocalNotifications.requestPermissions();
    }
  }, 100);
};
function prepareApiData(response: any) {
  // return new Promise(async (resolve, reject) => {
  let EntitySchema: ObjectSchema = { name: "", properties: {} };
  let EntitySchema2: ObjectSchema = { name: "", properties: {} };
  let EntitySchema3: ObjectSchema = { name: "", properties: {} };
  let EntitySchema4: ObjectSchema = { name: "", properties: {} };
  let insertData: any = [];
  let pinnedArticle = "";

  if (response.payload.apiEndpoint == appConfig.apiConfig.articles) {
    insertData = response.payload.data.data;
    EntitySchema = ArticleEntitySchema;
    pinnedArticle = "";
  } else if (response.payload.apiEndpoint == appConfig.apiConfig.archive) {
    insertData = response.payload.data.data;
    EntitySchema = VideoArticleEntitySchema;
    EntitySchema2 = ArticleEntitySchema;
    EntitySchema3 = ActivitiesEntitySchema;
    EntitySchema4 = FAQsSchema;
  } else if (
    response.payload.apiEndpoint == appConfig.apiConfig.countryGroups
  ) {
    insertData = response.payload.data.data;
    EntitySchema = CountrySchema;
  } else if (
    response.payload.apiEndpoint == appConfig.apiConfig.videoArticles
  ) {
    insertData = response.payload.data.data;
    EntitySchema = VideoArticleEntitySchema;
  } else if (
    response.payload.apiEndpoint == appConfig.apiConfig.dailyMessages
  ) {
    insertData = response.payload.data.data;
    EntitySchema = DailyHomeMessagesSchema;
  } else if (response.payload.apiEndpoint == appConfig.apiConfig.basicPages) {
    insertData = response.payload.data.data;
    EntitySchema = BasicPagesSchema;
  } else if (response.payload.apiEndpoint == appConfig.apiConfig.taxonomies) {
    const bundledGenders = taxonomydata?.[response.payload.data.langcode]?.[0]?.allData?.child_gender || [];
    const requiredGenderNames = bundledGenders.filter((item: any) => item.unique_name !== appConfig.childGenderUniqueName?.bothChildGender)
      .map((item: any) => item.unique_name).filter((name: any) => typeof name === 'string' && name.length > 0);
    const allData = normaliseTaxonomyContent(response.payload.data.data, Boolean(bundledGenders.length), requiredGenderNames);
    insertData.push({
      langCode: response.payload.data.langcode,
      allData: JSON.stringify(allData),
      standardDevData: JSON.stringify(
        response.payload.data.data.standard_deviation
      ),
    });
    EntitySchema = TaxonomySchema;
  } else if (response.payload.apiEndpoint == appConfig.apiConfig.activities) {
    insertData = response.payload.data.data;
    EntitySchema = ActivitiesEntitySchema;
  } else if (response.payload.apiEndpoint == appConfig.apiConfig.surveys) {
    insertData = response.payload.data.data;
    EntitySchema = SurveysSchema;
  } else if (response.payload.apiEndpoint == appConfig.apiConfig.milestones) {
    insertData = response.payload.data.data;
    EntitySchema = MilestonesSchema;
  } else if (
    response.payload.apiEndpoint == appConfig.apiConfig.childDevelopmentData
  ) {
    insertData = response.payload.data.data;
    EntitySchema = ChildDevelopmentSchema;
  } else if (
    response.payload.apiEndpoint == appConfig.apiConfig.childGrowthData
  ) {
    insertData = response.payload.data.data;
    EntitySchema = ChildGrowthSchema;
  } else if (response.payload.apiEndpoint == appConfig.apiConfig.vaccinations) {
    insertData = response.payload.data.data;
    EntitySchema = VaccinationSchema;
  } else if (
    response.payload.apiEndpoint == appConfig.apiConfig.healthCheckupData
  ) {
    insertData = response.payload.data.data;
    EntitySchema = HealthCheckUpsSchema;
  } else if (
    response.payload.apiEndpoint == appConfig.apiConfig.standardDeviation
  ) {
    insertData = response.payload.data.data;
    const language = response.payload.data.langcode || store?.getState?.()?.selectedCountry?.languageCode;
    validateGrowthReferenceContent(insertData, standardDevData?.[language]?.[0]);
    EntitySchema = StandardDevWeightForHeightSchema;
  } else if (response.payload.apiEndpoint == appConfig.apiConfig.faqs) {
    insertData = response.payload.data.data;
    EntitySchema = FAQsSchema;
  }
  return {EntitySchema, EntitySchema2, EntitySchema3, EntitySchema4, insertData, pinnedArticle};
}

export const replaceApiDataInRealm = async (responses: any[], identity?: CatalogueIdentity): Promise<string> => {
  try {
    const batches = responses.map(payload => prepareApiData({payload}));
    const result = await dataRealmCommon.replaceContent(batches.map(batch => ({
      schema: batch.EntitySchema, records: batch.insertData,
      articleRelation: batch.pinnedArticle,
    })), identity);
    return result === 'success' ? 'successinsert' : '';
  } catch { return ''; }
};

export const addApiDataInRealm = async (response: any): Promise<any> => {
  const {EntitySchema, EntitySchema2, EntitySchema3, EntitySchema4, insertData, pinnedArticle} = prepareApiData(response);
  if (EntitySchema == ArticleEntitySchema) {
    try {
      const saved = await dataRealmCommon.createArticles<ArticleEntity>(
        EntitySchema,
        insertData,
        pinnedArticle
      );
      if (saved !== "success") throw new Error("Article cache write was not confirmed");
      return "successinsert";
    } catch  {
      return "";
    }
  } else if (
    EntitySchema == VideoArticleEntitySchema &&
    response.payload.apiEndpoint == appConfig.apiConfig.archive
  ) {
    try {
      const saved = await dataRealmCommon.deleteDeltaData(
        EntitySchema.name,
        EntitySchema2.name,
        EntitySchema3.name,
        EntitySchema4.name,
        insertData
      );
      if (saved !== "success") throw new Error("Archive cache update was not confirmed");
      return "successinsert";
    } catch  {
      return "";
    }
  } else if (EntitySchema == StandardDevWeightForHeightSchema) {
    try {
      const saved = await dataRealmCommon.createStandardDev(insertData);
      if (saved !== "success") throw new Error("Chart reference cache write was not confirmed");
      return "successinsert";
    } catch  {
      return "";
    }
  } else {
    try {
      const saved = await dataRealmCommon.create(EntitySchema, insertData);
      if (saved !== "success") throw new Error("Content cache write was not confirmed");
      return "successinsert";
    } catch  {
      return "";
    }
  }

  // });
};
export const addSpaceToHtml = (htmlInput: any): any => {
  if (htmlInput !== null && htmlInput !== undefined) {
    let html = htmlInput;
    html = html.replace(/<[/]strong> /g, " </strong>");
    html = html.replace(/<[/]em> /g, " </em>");
    html = html.replace(/<[/]i> /g, " </i>");
    html = html.replace(/<[/]s> /g, " </s>");
    html = html.replace(/<[/]u> /g, " </u>");
    html = html.replace(/<[/]span> /g, " </span>");
    html = html.replace(/<[/]strong> /g, " </strong>");
    html = html.replace(/<[/]em> /g, " </em>");
    html = html.replace(/<[/]i> /g, " </i>");
    html = html.replace(/<[/]s> /g, " </s>");
    html = html.replace(/<[/]u> /g, " </u>");
    html = html.replace(/<[/]span> /g, " </span>");

    const baseUrl = apiUrlDevelop.replace(/\/api\/?$/, "").replace(/\/$/, "");
    html = html.replace(
      /(<img\b[^>]*?\s+src\s*=\s*)(["'])(.*?)\2/gi,
      (match: string, prefix: string, quote: string, src: string) => {
        const imageUrl = src.trim();
        if (!imageUrl) return match;
        // Preserve local/bundled/data sources rather than treating them as CMS paths.
        if (/^[a-z][a-z\d+.-]*:/i.test(imageUrl) && !/^https?:/i.test(imageUrl)) {
          return match;
        }
        try {
          const cmsUrl = new URL(baseUrl + "/");
          let resolvedSrc = imageUrl;
          const parsedImageUrl = new URL(imageUrl, cmsUrl);
          if (!/^https?:\/\//i.test(imageUrl)) {
            resolvedSrc = parsedImageUrl.href;
          } else if (
            cmsUrl.protocol === "https:" &&
            parsedImageUrl.protocol === "http:" &&
            parsedImageUrl.host === cmsUrl.host
          ) {
            // Old CMS HTML can contain HTTP URLs even when the CMS uses HTTPS.
            // Keep the complete path/query, including Drupal image-style tokens.
            resolvedSrc = imageUrl.replace(/^http:/i, "https:");
          }
          return `${prefix}${quote}${resolvedSrc}${quote}`;
        } catch {
          return match;
        }
      }
    );
    return html;
  }
};
const getTwoDigits = (number: any): string => {
  return (number < 10 ? "0" : "") + number;
};
export const formatDate = (dateData: any): any => {
  dateData = DateTime.fromJSDate(new Date(dateData));
  // console.log(dateData, "..before")
  // if (typeof dateData == "number") {
  //     dateData = DateTime.fromMillis(dateData)
  // }
  //console.log(DateTime.fromISO(dateData),".DateTime.fromISO(dateData)")
  // const day = DateTime.fromISO(dateData).day;
  // const month = DateTime.fromISO(dateData).month;
  // const year = DateTime.fromISO(dateData).year;
  //console.log(day+"."+month+"."+year,"..after");
  // const day = new Intl.DateTimeFormat(luxonDefaultLocale, { day: '2-digit' }).format(new Date(dateData));
  // const month = new Intl.DateTimeFormat(luxonDefaultLocale, { month: '2-digit' }).format(new Date(dateData));
  // const year = new Intl.DateTimeFormat(luxonDefaultLocale, { year: 'numeric' }).format(new Date(dateData));
  const dateView =
    getTwoDigits(dateData.day) +
    "." +
    getTwoDigits(dateData.month) +
    "." +
    dateData.year;
    const locale = getLanguageCode(store.getState().selectedCountry.languageCode)
  return flavor == "babuni"
    ? moment(dateView, "DD.MM.YYYY").locale(locale).format("DD.MM.YYYY")
    : moment(dateView, "DD.MM.YYYY").format("DD.MM.YYYY");
};
export const formatStringDate = (dateData: any): any => {
  dateData = DateTime.fromJSDate(new Date(dateData));
  //console.log(dateData,"..before1");
  // if (typeof dateData == "number") {
  //     dateData = DateTime.fromMillis(dateData)
  // }
  //console.log(DateTime.fromISO(dateData),".DateTime.fromISO(dateData)")

  //dateData=DateTime.fromJSDate(new Date(dateData));
  // const day = DateTime.fromISO(dateData).day;
  // const month = DateTime.fromISO(dateData).month;
  // const year = DateTime.fromISO(dateData).year;
  //console.log(day+"."+month+"."+year,"..after1")
  // const day = new Intl.DateTimeFormat(luxonDefaultLocale, { day: '2-digit' }).format(new Date(dateData));
  // const month = new Intl.DateTimeFormat(luxonDefaultLocale, { month: '2-digit' }).format(new Date(dateData));
  // const year = new Intl.DateTimeFormat(luxonDefaultLocale, { year: 'numeric' }).format(new Date(dateData));
  const dateView =
    getTwoDigits(dateData.day) +
    "." +
    getTwoDigits(dateData.month) +
    "." +
    dateData.year;
    const locale = getLanguageCode(store.getState().selectedCountry.languageCode);
  return flavor == "babuni"
    ? moment(dateView, "DD.MM.YYYY").locale(locale).format("DD.MM.YYYY")
    : moment(dateView, "DD.MM.YYYY").format("DD.MM.YYYY");
};

export const formatStringTime = (dateData: any): any => {
  //console.log(dateData, "dateData");
  if (typeof dateData == "number") {
    dateData = DateTime.fromMillis(dateData);
  }
  const hour = DateTime.fromISO(dateData).hour;
  const minute = DateTime.fromISO(dateData).minute;

  const formattedTime = getTwoDigits(hour) + ":" + getTwoDigits(minute);
  const locale = getLanguageCode(store.getState().selectedCountry.languageCode);
  console.log(formattedTime);
  return flavor == "babuni"
    ? moment(formattedTime, "hh:mm").locale(locale).format("hh:mm A")
    : moment(formattedTime, "hh:mm").locale("en").format("hh:mm A");
};
export const removeParams = (sParam: any): any => {
  if (sParam.indexOf("?") != -1) {
    const url = sParam.split("?")[0];
    return url;
  } else {
    return sParam;
  }
};
export const validateForm = (
  param: any,
  birthDate: any,
  isPremature: any,
  relationship: any,
  plannedTermDate: any,
  name?: any,
  gender?: any
): any => {
  // console.log('Check button here', relationship, gender, birthDate, param, name)
  if (birthDate == null || birthDate == undefined) {
    return false;
  } else {
    if (name == "" || name == null || name == undefined) {
      return false;
    }
    if (param == 0) {
      if (
        relationship == "" ||
        relationship == null ||
        relationship == undefined ||
        gender == "" ||
        gender == 0 ||
        gender == null ||
        gender == undefined
      ) {
        return false;
      }
    }
    if (param == 1) {
      if (
        gender == "" ||
        gender == 0 ||
        gender == null ||
        gender == undefined
      ) {
        return false;
      }
    }
    if (param == 2) {
      if (
        gender == "" ||
        gender == 0 ||
        gender == null ||
        gender == undefined
      ) {
        return false;
      }
    }
    if (param == 3) {
      if (
        relationship == "" ||
        relationship == null ||
        relationship == undefined
      ) {
        return false;
      }
    }
    if (param == 4) {
      console.log("param 4");
    }

    if (isPremature == "true") {
      if (plannedTermDate == null || plannedTermDate == undefined) {
        return false;
      } else {
        return true;
      }
    } else {
      return true;
    }
  }
};
export const validateParentsForm = (
  param: any,
  relationship: any,
  name?: any
): any => {
  if (name == "" || name == null || name == undefined) {
    return false;
  }
  if (param == 0) {
    if (
      relationship == "" ||
      relationship == null ||
      relationship == undefined
    ) {
      return false;
    }
  }

  if (param == 3) {
    if (
      relationship == "" ||
      relationship == null ||
      relationship == undefined
    ) {
      return false;
    }
  }
  if (param == 4) {
    console.log("param 4");
  } else {
    return true;
  }
};
export const trimWhiteSpacePayload = (str: any): any => {
  return str.length ? str.trim() : str;
};
export const randomArrayShuffle = <T>(array: T[]): T[] => {
  const result = [...array]; // clone to avoid mutation
  let currentIndex = result.length;

  while (currentIndex > 0) {
    const randomIndex = Math.floor(Math.random() * currentIndex--);
    [result[currentIndex], result[randomIndex]] = [
      result[randomIndex],
      result[currentIndex],
    ];
  }

  return result;
};

/**
 * Get YouTube video ID from given url.
 */

export const getYoutubeId = (url: string): string => {
  let rval: string = url;
  if (url?.indexOf("shorts/") !== -1) {
    const re = new RegExp("shorts/([^?&/]+)", "img");
    const result = re.exec(url);

    if (result && result[1]) {
      return result[1];
    }
  }
  if (url?.indexOf("youtu.be") === -1) {
    const re = new RegExp("v=([^&]+)", "img");
    const result = re.exec(url);

    if (result && result[1]) {
      rval = result[1];
    }
  }

  if (url?.indexOf("youtu.be") !== -1) {
    const re = new RegExp("youtu.be/([^?]+)", "img");
    const result = re.exec(url);

    if (result && result[1]) {
      rval = result[1];
    }
  }

  return rval;
};

/**
 * Get Vimeo video ID from given url.
 *
 * url = https://vimeo.com/277586602?foo=bar
 */
export const getVimeoId = (url: string): string => {
  let rval: string = url;

  const re = new RegExp("vimeo.com/([0-9]+)[^0-9]*", "img");
  const result = re.exec(url);

  if (result && result[1]) {
    rval = result[1];
  }

  return rval;
};
const formatImportedMeasures = async (source: any): Promise<any> => {
  const legacy = typeof source === "string";
  const measures = legacy ? JSON.parse(source || "[]") : source;
  if (!Array.isArray(measures)) throw new Error("Backup contains invalid nested records");
  const normaliseValue = (value: unknown): string => {
    validateBackupMeasurementValue(value);
    if (value == null) return "";
    if (typeof value === "string") return value;
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    throw new Error("Backup contains invalid measurement values");
  };
  const legacyNumber = (value: unknown): number => {
    const text = normaliseValue(value).trim();
    if (!text) return NaN;
    return Number(text);
  };
  return measures.map((sourceMeasure: any) => {
    const measure = {...sourceMeasure};
    if (legacy) {
      measure.uuid = uuidv4();
      if (measure.didChildGetVaccines == false) measure.vaccineIds = "";
      else measure.vaccineIds = JSON.stringify((measure.vaccineIds || []).map((uuid: any) => ({uuid})));
      if (typeof measure.measurementPlace === "string") measure.measurementPlace = measure.measurementPlace === "doctor" ? 0 : 1;
      if ("length" in measure) {
        const height = legacyNumber(measure.length);
        const weight = legacyNumber(measure.weight);
        measure.isChildMeasured = Number.isFinite(height) && Number.isFinite(weight);
        measure.height = Number.isFinite(height) ? height.toFixed(2) : "";
        measure.weight = Number.isFinite(weight) ? (weight / 1000).toFixed(2) : "";
        delete measure.length;
      }
    }
    return {...measure, weight: normaliseValue(measure.weight), height: normaliseValue(measure.height)};
  });
};
const callAsyncOperationdatetime = async (rem: any): Promise<any> => {
  const remnew = {
    reminderDate: rem?.reminderDate,
    reminderTime: rem?.reminderTime,
    reminderType: rem?.reminderType,
    uuid: rem?.uuid,
    reminderDateDefined:
      rem.reminderDateDefined && rem.reminderDateDefined > 0
        ? rem.reminderDateDefined
        : rem.reminderDate,
    reminderTimeDefined:
      rem.reminderTimeDefined && rem.reminderTimeDefined > 0
        ? rem.reminderTimeDefined
        : rem.reminderTime - 60000,
  };
  return await remnew;
};

const formatImportedReminders = async (reminders: any): Promise<any> => {
  console.log("remideer length is", reminders.length);
  if (reminders.length == 0) {
    // Both historical empty strings and current empty arrays mean no alarms.
    return [];
  } else {
    if (typeof reminders === "object" && reminders !== null) {
      //import from new app's exported files
      const importedReminders: any[] = [...reminders];
      const results: any[] = await Promise.all(
        importedReminders.map(async (item: any): Promise<any> => {
          const item2 = await callAsyncOperationdatetime(item);
          return item2;
        })
      );
      return results;
    } else {
      //import from old app's exported files
      const importedReminders = JSON.parse(reminders);
      const results = await Promise.all(importedReminders.map(async (reminder: any) => {
        // JSON framing alone does not establish which reminder fields were used.
        if (!("date" in reminder) && !("time" in reminder)) {
          return callAsyncOperationdatetime(reminder);
        }
        const reminderUUID = reminder.uuid;
        reminder.reminderDate = Number(reminder.date);
        reminder.reminderTime = Number(reminder.time);
        reminder.reminderDateDefined = Number(reminder.date);
        reminder.reminderTimeDefined = Number(reminder.time) - 60000;
        reminder.reminderType = "healthCheckup";
        reminder.uuid = reminderUUID;
        delete reminder.date;
        delete reminder.time;
        return reminder;
      }));
      return results;
    }
  }
};

export const getLanguageCode = (languageCode: string): string => {
  const validLanguageCodes = moment.locales(); // Moment.js locales
  const localeList = [
    { name: "Kosovo", lcode: "xk-sq", locale: "sq" },
    { name: "Kosovo", lcode: "xk-rs", locale: "sr" },
    { name: "Bangladesh", lcode: "bn", locale: "bn" },
    { name: "Albania (Shqipëria)", lcode: "al-sq", locale: "sq" },
    { name: "Belarus (Беларусь)", lcode: "by-be", locale: "be" },
    { name: "Belarus (Беларусь)", lcode: "by-ru", locale: "ru" },
    { name: "Bulgaria (България)", lcode: "bg-bg", locale: "bg" },
    { name: "Greece (Ελλάδα)", lcode: "gr-el", locale: "el" },
    { name: "Kyrgyzstan (Кыргызстан)", lcode: "kg-ky", locale: "ky" },
    { name: "Kyrgyzstan (Кыргызстан)", lcode: "kg-ru", locale: "ru" },
    { name: "Moldova (Moldova)", lcode: "md-ro", locale: "ro" },
    { name: "Montenegro (Crna Gora)", lcode: "me-cnr", locale: "me" },
    {
      name: "North Macedonia (Северна Македонија)",
      lcode: "mk-mk",
      locale: "sq",
    },
    {
      name: "North Macedonia (Северна Македонија)",
      lcode: "mk-sq",
      locale: "mk",
    },
    { name: "Romania (România)", lcode: "ro-ro", locale: "ro" },
    { name: "Serbia (Srbija)", lcode: "rs-sr", locale: "sr" },
    { name: "Serbia (Srbija)", lcode: "rs-en", locale: "en" },
    { name: "Slovakia (Slovensko)", lcode: "sk", locale: "sk" },
    { name: "Tajikistan (Тоҷикистон)", lcode: "tj-tg", locale: "tg" },
    { name: "Tajikistan (Тоҷикистон)", lcode: "tj-ru", locale: "ru" },
    { name: "Ukraine (Україна)", lcode: "uk", locale: "uk" },
    { name: "Uzbekistan (Oʻzbekiston)", lcode: "uz-uz", locale: "uz" },
    { name: "Uzbekistan (Oʻzbekiston)", lcode: "uz-ru", locale: "ru" },
    { name: "Uzbekistan (Oʻzbekiston)", lcode: "uz-kaa", locale: "uz" },
    { name: "English", lcode: "en", locale: "en" },
    { name: "Russian", lcode: "ru", locale: "ru" },
    { name: "Türkiye", lcode: "tr", locale: "tr" },
    { name: "Español", lcode: "ec-es", locale: "es" },
  ];

  // Process the input code
  const processedCode = languageCode.includes("-")
    ? languageCode.split("-")[1] // Extract part after '-'
    : languageCode;

  // Check if the languageCode or processedCode is valid
  if (
    validLanguageCodes.includes(languageCode) ||
    validLanguageCodes.includes(processedCode)
  ) {
    return processedCode;
  }

  // Search for a matching locale in localeList based on the lcode
  const match = localeList.find((entry) => entry.lcode === languageCode);
  if (match) {
    return match.locale; // Return the matching locale
  }

  // Fallback to "en" if no match is found
  return "en";
};

export const getDatePickerLocale = (languageCode: string): string => {
  switch (languageCode) {
    case "rs-sr":
      return "sr-Latn-RS";
    case "xk-rs":
      return "sr-Latn-XK";
    default:
      return getLanguageCode(languageCode);
  }
};
// Historical numeric IDs from the eight instance configurations. Target taxonomies
// may use different numbers for the same stable boy/girl identifiers.
const historicalGenderIds: Record<string, string> = {
  40:'boy', 41:'girl', 526:'boy', 531:'girl', 656:'boy', 661:'girl',
  691:'boy', 696:'girl', 706:'boy', 711:'girl',
};
function importedGender(value: string | number, genders: any[]): number {
  const text = String(value ?? '').trim().toLowerCase();
  const numeric = /^\d+$/.test(text);
  if (numeric && genders?.some(entry => Number(entry.id) === Number(text))) return Number(text);
  const name = numeric ? historicalGenderIds[text] : text;
  const target = genders?.find(entry => entry.unique_name?.toLowerCase() === name);
  if (target) return Number(target.id);
  if (name === 'boy' && appConfig.boyChildGender) return appConfig.boyChildGender;
  if (name === 'girl' && appConfig.girlChildGender) return appConfig.girlChildGender;
  if (numeric) return Number(text);
  if (!text) return 0;
  throw new Error('Unsupported or damaged backup');
}
//child data get
export const getChild = async (child: any, genders: any): Promise<any> => {
  try {
    const checkPhotoUri =
      child.photoUri != null ? CHILDREN_PATH + child.photoUri : CHILDREN_PATH;
    const photoUri = await RNFS.exists(String(checkPhotoUri));
    const childmeasures: any = await formatImportedMeasures(child.measures);
    console.log("reminders output---", childmeasures);
    const childreminders = await formatImportedReminders(child.reminders);
    console.log("reminders output---", childreminders);
    const isPremature: any = child?.isPremature === true || child?.isPremature === "true" ? "true" : "false";
    const autoChild: any = child?.autoChild === true || child?.autoChild === "true" ? "true" : "false";
    const childName: any =
      "name" in child === true
        ? child.name
        : "childName" in child === true
        ? child.childName
        : "";
    console.log(isPremature, "..isPremature..");
    const genderValue = importedGender(child.gender, genders);
    let favoriteadvices: any[] = [],
      favoritegames: any[] = [];
    if (child && child.favoriteadvices && child.favoriteadvices.length > 0) {
      favoriteadvices = [...child.favoriteadvices];
    } else {
      favoriteadvices = [];
    }
    if (child && child.favoritegames && child.favoritegames.length > 0) {
      favoritegames = [...child.favoritegames];
    } else {
      favoritegames = [];
    }
    console.log("Child fav games and articles", favoriteadvices, favoritegames);
    const inFuture = isFutureDate(child.birthDate);
    //planned will be date of birth se aage ka and birthdate ka diff 4weeks and above hai then premature true
    return {
      uuid: child.uuid,
      childName: childName,
      gender: genderValue,
      photoUri: photoUri ? child.photoUri : "",
      createdAt: child.createdAt,
      updatedAt: child.updatedAt,
      plannedTermDate: child.plannedTermDate,
      birthDate: child.birthDate,
      babyRating: child.babyRating,
      measurementPlace: child.measurementPlace,
      measures: childmeasures,
      comment: child.comment,
      checkedMilestones: child.checkedMilestones,
      reminders: childreminders,
      isMigrated: true,
      isPremature: isPremature,
      // A due date passing does not establish that an expected child was born.
      // Preserve stored flags; only infer dates for legacy files without one.
      isExpected: child.isExpected === true || child.isExpected === "true" ? "true"
        : child.isExpected === false || child.isExpected === "false" ? "false"
        : inFuture == true ? "true" : "false",
      favoriteadvices: favoriteadvices,
      favoritegames: favoritegames,
      autoChild: autoChild,
    };
  } catch (error) {
    console.error("Error in getChild:", diagnosticError(error instanceof Error ? error : "Backup conversion failed"));
    throw error; // Re-throw the error for handling in the calling function
  }
};

type DigitLanguage = "bn" | "hin" | "urd" | "ar" | "tr" | "en";

export function convertDigits(inputString: any, targetLanguage: DigitLanguage): string {
  return localisedDigits(inputString, targetLanguage);
}

/**
 * Checks if the selected country has "Pregnancy" content enabled.
 *
 * @returns {boolean} - Returns true if the selected country has `content_toggle` set to "Pregnancy", otherwise false.
 */
export function isPregnancy() {
  try {
    const allCountries = JSON.parse(
      store.getState().selectedCountry.countries || "[]"
    );
    const countryId = store.getState()?.selectedCountry?.countryId;
    return allCountries.some(
      (country: any) =>
        country.CountryID == countryId && country.content_toggle == ""
    );
  } catch (err) {
    console.log("[err]", err);
  }
}

const suffixCache = new Map<string, string[]>();
export const suffixes = (
  term: string,
  minLength: number,
  maxSuffixes = 5
): string[] => {
  if (suffixCache.has(term)) return suffixCache.get(term)!;

  const tokens: string[] = [];
  const maxStart = Math.min(term.length - minLength, maxSuffixes - 1);

  for (let i = 0; i <= maxStart; i++) {
    tokens.push(term.slice(i));
  }

  suffixCache.set(term, tokens);
  return tokens;
};

export const miniSearchConfig = {
  processTerm: (term: string) => suffixes(term, appConfig.searchMinimumLength),
  extractField: (document: any, fieldName: string): string => {
    const arrFields = fieldName.split(".");

    if (arrFields.length === 2) {
      const [parent, child] = arrFields;
      return Array.isArray(document[parent])
        ? document[parent].map((item: any) => item?.[child] ?? "").join(" ")
        : "";
    }

    if (arrFields.length === 3) {
      const [level1, level2, level3] = arrFields;
      return Array.isArray(document[level1])
        ? document[level1]
            .flatMap((item: any) => item?.[level2] ?? [])
            .map((subItem: any) => subItem?.[level3] ?? "")
            .join(" ")
        : "";
    }
    // Fallback for single-level or deep nested fields
    return (
      arrFields.reduce((acc: any, key: string) => acc?.[key], document) ?? ""
    );
  },
  searchOptions: {
    boost: {
      title: 2,
      summary: 1.5,
      body: 1,
      meta_keywords: 1,
      keywords: 1,
    },
    bm25: { k: 1.0, b: 0.7, d: 0.5 },
    tokenize: (text: string) => {
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      const bigrams = [];
      for (let i = 0; i < words.length - 1; i++) {
        bigrams.push(`${words[i]} ${words[i + 1]}`);
      }
      console.log("tokens 2 is--",[...words, ...bigrams])
      return [...words, ...bigrams];
    },
    combineWith: "OR" as const,
    fuzzy: true,
    // prefix true means it will contain "foo" then search for "foobar"
    prefix: true,
    weights: {
      fuzzy: 0.6,
      prefix: 0.6,
    },
  },
  fields: [
    "title",
    "summary",
    "body",
    "meta_keywords",
    "keywords",
  ],
  storeFields: [
    "id",
    "type",
    "title",
    "created_at",
    "summary",
    "body",
    "category",
    "child_age",
    "child_gender",
    "parent_gender",
    "keywords",
    "related_articles",
    "related_video_articles",
    "premature",
    "cover_image",
    "cover_video",
    "related_articles",
    "embedded_images",
  ],
};

export const miniSearchConfigActivity = {
  processTerm: (term: string) => suffixes(term, appConfig.searchMinimumLength),
  // tokenize: (text) => {
  //   const words = text.toLowerCase().split(/\s+/);
  //   const ngrams = [];
  //   for (let i = 0; i < words.length - 1; i++) {
  //     ngrams.push(`${words[i]} ${words[i + 1]}`); // Create bigrams
  //   }
  //   return [...words, ...ngrams]; // Return both single words and bigrams
  // },
  extractField: (document: { [x: string]: any; }, fieldName: string): any => {
    const arrFields = fieldName.split(".");
    if (arrFields.length === 2) {
      return (document[arrFields[0]] || [])
        .map((arrField: any) => arrField[arrFields[1]] || "")
        .join(" ");
    } else if (arrFields.length === 3) {
      const tmparr = (document[arrFields[0]] || []).flatMap(
        (arrField: any) => arrField[arrFields[1]] || []
      );
      return tmparr.map((s: any) => s[arrFields[2]] || "").join(" ");
    }
    return fieldName.split(".").reduce((doc, key) => doc && doc[key], document);
  },
  searchOptions: {
    boost: { title: 2, summary: 1.5, body: 1 },
    bm25: { k: 1.0, b: 0.7, d: 0.5 },
    fuzzy: true,
    // prefix true means it will contain "foo" then search for "foobar"
    prefix: true,
    weights: {
      fuzzy: 0.6,
      prefix: 0.6,
    },
  },
  fields: ["title", "summary", "body"],
  storeFields: [
    "id",
    "type",
    "title",
    "created_at",
    "updated_at",
    "summary",
    "body",
    "activity_category",
    "equipment",
    "type_of_support",
    "child_age",
    "cover_image",
    "related_milestone",
    "mandatory",
    "embedded_images",
  ],
};
