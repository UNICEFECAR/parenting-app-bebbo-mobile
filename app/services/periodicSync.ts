import { appConfig } from "../instances";
import { DateTime } from "luxon";
import { useAppSelector } from "../../App";

export const useAllPeriodicSyncData = (): any => {
  const userIsOnboarded = useAppSelector(
    (state: any) => state.utilsData.userIsOnboarded,
  );
  const monthlyDownloadDate = useAppSelector(
    (state: any) => state.utilsData.monthlyDownloadDate,
  );
  const incrementalSyncDT = useAppSelector(
    (state: any) => state.utilsData.incrementalSyncDT || {},
  );
  const monthlyRequests = [
    {
      apiEndpoint: appConfig.apiConfig.taxonomies,
      method: 'get',
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.videoArticles,
      method: 'get',
      postdata: incrementalSyncDT['videoArticlesDatetime'] ? { datetime: incrementalSyncDT['videoArticlesDatetime'] } : {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.activities,
      method: 'get',
      postdata: incrementalSyncDT['activitiesDatetime'] ? { datetime: incrementalSyncDT['activitiesDatetime'] } : {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.faqs,
      method: 'get',
      postdata: incrementalSyncDT['faqsDatetime'] ? { datetime: incrementalSyncDT['faqsDatetime'] } : {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.archive,
      method: 'get',
      postdata: incrementalSyncDT['archiveDatetime'] ? { datetime: incrementalSyncDT['archiveDatetime'] } : incrementalSyncDT['faqPinnedContentDatetime'] ? { datetime: incrementalSyncDT['faqPinnedContentDatetime'] } : {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.basicPages,
      method: 'get',
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.dailyMessages,
      method: 'get',
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.milestones,
      method: 'get',
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.childDevelopmentData,
      method: 'get',
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.vaccinations,
      method: 'get',
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.healthCheckupData,
      method: 'get',
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.standardDeviation,
      method: 'get',
      postdata: {},
      saveinDB: true,
    }
  ];
  // Articles for all ages are added by LoadingScreen; strings join in the saga.
  const elapsedDays = DateTime.now().diff(
    DateTime.fromMillis(monthlyDownloadDate || 0), 'days',
  ).days;
  const downloadMonthlyData = userIsOnboarded === true &&
    elapsedDays >= appConfig.monthlyPeriodicSyncDays;
  return {downloadMonthlyData, apiJsonData: downloadMonthlyData ? monthlyRequests : []};
};
