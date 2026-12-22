import {
  appConfig, articledata, ActivitiesData, basicPagesData, taxonomydata,
  dailyHomeNotificationdata, standardDevData, vaccineData, healthCheckupsData,
  ChildDevelopmentData, MileStonesData, VideoArticleData, SurveyData, FaqsData,
} from '../instances';
import {replaceApiDataInRealm} from './Utils';

/** Replace the complete language catalogue in one transaction, never with another locale. */
export async function installBundledCatalogue(languageCode: string): Promise<void> {
  const taxonomy = taxonomydata[languageCode]?.[0];
  if (!taxonomy?.allData || !Array.isArray(articledata[languageCode])) {
    throw new Error('Selected language has no bundled catalogue');
  }
  const api = appConfig.apiConfig;
  const entries: [string, any][] = [
    [api.articles, articledata[languageCode]], [api.activities, ActivitiesData[languageCode]],
    [api.basicPages, basicPagesData[languageCode]], [api.dailyMessages, dailyHomeNotificationdata[languageCode]],
    [api.vaccinations, vaccineData[languageCode]], [api.healthCheckupData, healthCheckupsData[languageCode]],
    [api.childDevelopmentData, ChildDevelopmentData[languageCode]], [api.milestones, MileStonesData[languageCode]],
    [api.videoArticles, VideoArticleData[languageCode]], [api.surveys, SurveyData[languageCode]],
    [api.faqs, FaqsData[languageCode]],
  ];
  const responses = entries.map(([apiEndpoint, records]) => ({
    apiEndpoint, status: 200, data: {status: 200, data: records ?? []},
  }));
  responses.push({apiEndpoint: api.taxonomies, status: 200,
    data: {status: 200, langcode: taxonomy.langCode, data: {...taxonomy.allData, standard_deviation: taxonomy.standardDevData?.standard_deviation ?? taxonomy.allData.standard_deviation ?? []}}} as any);
  responses.push({apiEndpoint: api.standardDeviation, status: 200,
    data: {status: 200, data: standardDevData[languageCode]?.[0] ?? {weight_for_height: [], height_for_age: []}}});
  if (await replaceApiDataInRealm(responses) !== 'successinsert') {
    throw new Error('Unable to install selected language catalogue');
  }
}
