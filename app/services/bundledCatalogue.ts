import {catalogueIdentity} from './catalogueIdentity';
import {
  appConfig, articledata, ActivitiesData, basicPagesData, taxonomydata,
  dailyHomeNotificationdata, standardDevData, vaccineData, healthCheckupsData,
  ChildDevelopmentData, MileStonesData, VideoArticleData, SurveyData, FaqsData,
} from '../instances';
import {replaceApiDataInRealm} from './Utils';

/** Read the selected language's bundled records without writing to Realm. */
function bundledCatalogueResponses(languageCode: string): any[] {
  const taxonomy = taxonomydata[languageCode]?.[0];
  const api = appConfig.apiConfig;
  const entries: [string, any][] = [
    [api.articles, articledata[languageCode]], [api.activities, ActivitiesData[languageCode]],
    [api.basicPages, basicPagesData[languageCode]], [api.dailyMessages, dailyHomeNotificationdata[languageCode]],
    [api.vaccinations, vaccineData[languageCode]], [api.healthCheckupData, healthCheckupsData[languageCode]],
    [api.childDevelopmentData, ChildDevelopmentData[languageCode]], [api.milestones, MileStonesData[languageCode]],
    [api.videoArticles, VideoArticleData[languageCode]], [api.surveys, SurveyData[languageCode]],
    [api.faqs, FaqsData[languageCode]],
  ];
  const responses: any[] = entries.map(([apiEndpoint, records]) => ({
    apiEndpoint, status: 200, data: {status: 200, data: records ?? []},
  }));
  if (taxonomy?.allData) responses.push({apiEndpoint: api.taxonomies, status: 200,
    data: {status: 200, langcode: taxonomy.langCode, data: {...taxonomy.allData, standard_deviation: taxonomy.standardDevData?.standard_deviation ?? taxonomy.allData.standard_deviation ?? []}}} as any);
  responses.push({apiEndpoint: api.standardDeviation, status: 200,
    data: {status: 200, langcode: languageCode, data: standardDevData[languageCode]?.[0] ?? {weight_for_height: [], height_for_age: []}}});
  return responses;
}

/** A 204 full response can use the same per-language data as offline startup. */
export function getBundledContentResponse(languageCode: string, apiEndpoint: string): any {
  return bundledCatalogueResponses(languageCode).find(response => response.apiEndpoint === apiEndpoint);
}

/** Replace the complete language catalogue in one transaction, never with another locale. */
export async function installBundledCatalogue(languageCode: string, target?: any): Promise<void> {
  if (!taxonomydata[languageCode]?.[0]?.allData || !Array.isArray(articledata[languageCode])) {
    throw new Error('Selected language has no bundled catalogue');
  }
  const responses = bundledCatalogueResponses(languageCode);
  if (await replaceApiDataInRealm(responses, target ? catalogueIdentity({...target, languageCode}) : undefined) !== 'successinsert') {
    throw new Error('Unable to install selected language catalogue');
  }
}
