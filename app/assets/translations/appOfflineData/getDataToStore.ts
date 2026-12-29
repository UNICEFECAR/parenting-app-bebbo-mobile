import { ObjectSchema } from "realm";
import { dataRealmCommon } from "../../../database/dbquery/dataRealmCommon";
import { ActivitiesEntity, ActivitiesEntitySchema } from "../../../database/schema/ActivitiesSchema";
import { ArticleEntity, ArticleEntitySchema } from "../../../database/schema/ArticleSchema";
import { BasicPagesEntity, BasicPagesSchema } from "../../../database/schema/BasicPagesSchema";
import { ChildDevelopmentEntity, ChildDevelopmentSchema } from "../../../database/schema/ChildDevelopmentSchema";
import { DailyHomeMessagesEntity, DailyHomeMessagesSchema } from "../../../database/schema/DailyHomeMessagesSchema";
import { FAQsEntity, FAQsSchema } from "../../../database/schema/FAQsSchema";
import { MilestonesEntity, MilestonesSchema } from "../../../database/schema/MilestonesSchema";
import { StandardDevHeightForAgeEntity, StandardDevHeightForAgeSchema } from "../../../database/schema/StandardDevHeightForAgeSchema";
import { StandardDevWeightForHeightEntity, StandardDevWeightForHeightSchema } from "../../../database/schema/StandardDevWeightForHeightSchema";
import { SurveysSchema } from '../../../database/schema/SurveysSchema';
import { TaxonomyEntity, TaxonomySchema } from "../../../database/schema/TaxonomySchema";
import { VaccinationEntity, VaccinationSchema } from "../../../database/schema/VaccinationSchema";
import { VideoArticleEntity, VideoArticleEntitySchema } from "../../../database/schema/VideoArticleSchema";
import { setAllArticleData } from "../../../redux/reducers/articlesSlice";
import { setAllActivitiesData, setAllChildDevData, setAllFaqsData, setAllHealthCheckupsData, setAllMileStonesData, setAllSurveyData, setAllTaxonomyData, setAllTermsData, setAllVaccineData, setAllVideoArticlesData, setDailyMessagesData, setStandardDevHFAData, setStandardDevWFHData } from "../../../redux/reducers/utilsSlice";
import { HealthCheckUpsEntity, HealthCheckUpsSchema } from './../../../database/schema/HealthCheckUpsSchema';
import { SurveysEntity } from './../../../database/schema/SurveysSchema';
import { appConfig } from "../../../instances";
import { basicPagesData, taxonomydata, articledata, dailyHomeNotificationdata, standardDevData, vaccineData, healthCheckupsData, ChildDevelopmentData, MileStonesData, VideoArticleData, ActivitiesData, SurveyData, FaqsData, countryData } from '../../../instances';
import { Country, CountrySchema } from "../../../database/schema/CountrySchema";
import { setCountriesStore } from '../../../redux/reducers/localizationSlice';
export const getDataToStore = async (
    languageCode: string,
    dispatch: any,
    SchemaToUse: ObjectSchema,
    SchemaEntity: any,
    jsonData: any,
    setAllHardcodedData: any,
    sortBy?: any,
    _currentChildData?: any,
    requireStoredContent = false
  ): Promise<any> => {
    if (requireStoredContent) {
      const realm = await dataRealmCommon.openRealm();
      if (!realm) throw new Error('Content storage unavailable');
      const rows = sortBy ? realm.objects(SchemaToUse.name).sorted(sortBy) : realm.objects(SchemaToUse.name);
      dispatch(setAllHardcodedData(rows));
      return rows;
    }
    let offlineData: any;
  
    if (SchemaToUse.name == StandardDevWeightForHeightSchema.name) {
      offlineData = jsonData[languageCode] ? jsonData[languageCode][0]?.weight_for_height : undefined;
      if (!offlineData) {
        offlineData = [];
      }
    } else if (SchemaToUse.name == StandardDevHeightForAgeSchema.name) {
      offlineData = jsonData[languageCode] ? jsonData[languageCode][0]?.height_for_age : undefined;
      if (!offlineData) {
        offlineData = [];
      }
    } else {
      offlineData = jsonData[languageCode];
      if (offlineData == undefined || offlineData == "" || offlineData == null) {
        offlineData = [];
      }
    }
  
    const databaseData2 = await dataRealmCommon.getData<typeof SchemaEntity>(SchemaToUse, sortBy);
  
    const dataToStore = databaseData2;
    console.log(SchemaToUse.name,'offlineData is......',offlineData,dataToStore)
    // console.log('stringify offlineData is',JSON.stringify(offlineData))
    if (dataToStore?.length > 0) {
      dispatch(setAllHardcodedData(dataToStore));
      return dataToStore;
    }
  
    /**
     * DB is empty here.
     * So insert bundled offline data into Realm first,
     * then read again from Realm and dispatch DB data.
     */
    if (offlineData?.length > 0) {
      try {
        if (SchemaToUse.name == ArticleEntitySchema.name) {
          await dataRealmCommon.createArticles(
            SchemaToUse,
            offlineData,
            ""
          );
        } else if (
          SchemaToUse.name == StandardDevWeightForHeightSchema.name ||
          SchemaToUse.name == StandardDevHeightForAgeSchema.name
        ) {
            let updatedOfflineData : any = [];
            updatedOfflineData = jsonData[languageCode] ? jsonData[languageCode][0] : []
          // Fill only the absent collection; retain its downloaded partner.
          const weight = await dataRealmCommon.getData(StandardDevWeightForHeightSchema);
          const height = await dataRealmCommon.getData(StandardDevHeightForAgeSchema);
          await dataRealmCommon.createStandardDev({
            weight_for_height: weight?.length ? JSON.parse(JSON.stringify(weight)) : updatedOfflineData.weight_for_height,
            height_for_age: height?.length ? JSON.parse(JSON.stringify(height)) : updatedOfflineData.height_for_age,
          });
        } 
        else if(SchemaToUse.name == TaxonomySchema.name) {
            let updatedOfflineData : any = [];
            updatedOfflineData = {
                langCode: offlineData[0].langCode,
                allData: JSON.stringify(offlineData[0].allData),
                standardDevData: JSON.stringify(offlineData[0].standardDevData.standard_deviation),
            }
            await dataRealmCommon.create(SchemaToUse, [updatedOfflineData]);
        } 
        else {
          await dataRealmCommon.create(SchemaToUse, offlineData);
        }
  
        const insertedData = await dataRealmCommon.getData<typeof SchemaEntity>(
          SchemaToUse,
          sortBy
        );
  
        if (insertedData?.length > 0) {
          dispatch(setAllHardcodedData(insertedData));
          return insertedData;
        }
      } catch (error) {
        console.log(
          "Error while inserting offline data into Realm for schema:",
          SchemaToUse.name,
          error
        );
      }
    }
  
    /**
     * Final fallback.
     * If insert failed or offlineData was empty, keep old behavior.
     */
    dispatch(setAllHardcodedData(JSON.stringify(offlineData)));
    return offlineData;
  };
const getAllDataToStore = async (languageCode: string, dispatch: any, prevPage: string, _activeChild?: any): Promise<any> => {
    // return new Promise(async (resolve) => {
    if (prevPage == "CountryLanguageSelection") {
        // try {
        let Entity: any;
        await getDataToStore(languageCode, dispatch, BasicPagesSchema, Entity as BasicPagesEntity, basicPagesData, setAllTermsData);
        await getDataToStore(languageCode, dispatch, TaxonomySchema, Entity as TaxonomyEntity, taxonomydata, setAllTaxonomyData);
        return "success";
    }
    else if (prevPage == "AddEditChild") {
        let Entity: any;
        await getDataToStore(languageCode, dispatch, ArticleEntitySchema, Entity as ArticleEntity, articledata, setAllArticleData, "");
        return "success";
    }
    else if (prevPage == "") {
        let Entity: any;
        console.log(countryData, 'Prevpage is', prevPage, languageCode);
        await getDataToStore(appConfig.languageCode, dispatch, CountrySchema, Entity as Country, countryData, setCountriesStore);
        return "success";
    }
    else if (prevPage == "Terms") {
        let Entity: any;
        await getDataToStore(languageCode, dispatch, DailyHomeMessagesSchema, Entity as DailyHomeMessagesEntity, dailyHomeNotificationdata, setDailyMessagesData, 'id');
        await getDataToStore(languageCode, dispatch, StandardDevWeightForHeightSchema, Entity as StandardDevWeightForHeightEntity, standardDevData, setStandardDevWFHData);
        await getDataToStore(languageCode, dispatch, StandardDevHeightForAgeSchema, Entity as StandardDevHeightForAgeEntity, standardDevData, setStandardDevHFAData);
        await getDataToStore(languageCode, dispatch, VaccinationSchema, Entity as VaccinationEntity, vaccineData, setAllVaccineData);
        await getDataToStore(languageCode, dispatch, HealthCheckUpsSchema, Entity as HealthCheckUpsEntity, healthCheckupsData, setAllHealthCheckupsData);
        await getDataToStore(languageCode, dispatch, ChildDevelopmentSchema, Entity as ChildDevelopmentEntity, ChildDevelopmentData, setAllChildDevData);
        await getDataToStore(languageCode, dispatch, MilestonesSchema, Entity as MilestonesEntity, MileStonesData, setAllMileStonesData);
        await getDataToStore(languageCode, dispatch, VideoArticleEntitySchema, Entity as VideoArticleEntity, VideoArticleData, setAllVideoArticlesData);
        await getDataToStore(languageCode, dispatch, ActivitiesEntitySchema, Entity as ActivitiesEntity, ActivitiesData, setAllActivitiesData);
        await getDataToStore(languageCode, dispatch, SurveysSchema, Entity as SurveysEntity, SurveyData, setAllSurveyData);
        await getDataToStore(languageCode, dispatch, FAQsSchema, Entity as FAQsEntity, FaqsData, setAllFaqsData);
        return "success";
    } else if (prevPage == "ChildSetup") {
        let Entity: any;
        await getDataToStore(languageCode, dispatch, ArticleEntitySchema, Entity as ArticleEntity, articledata, setAllArticleData, "");
        return "success";
    } else {
        return "fail";
    }
    // });


}

export const getAllDataOnRetryToStore = async (apiEndpoint: string, languageCode: string, dispatch: any, _prevPage: string, _activeChild?: any, requireStoredContent = false): Promise<any> => {
    // return new Promise(async (resolve) => {
    console.log("apiEndpoint",apiEndpoint)
    let Entity: any;
    const load = (...args: Parameters<typeof getDataToStore>) => {
      args[8] = requireStoredContent;
      return getDataToStore(...args);
    };
    if (apiEndpoint == appConfig.apiConfig.basicPages) {
        try {
            await load(languageCode, dispatch, BasicPagesSchema, Entity as BasicPagesEntity, basicPagesData, setAllTermsData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching basic pages data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.taxonomies) {
        try {
            await load(languageCode, dispatch, TaxonomySchema, Entity as TaxonomyEntity, taxonomydata, setAllTaxonomyData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching taxonomies data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.countryGroups) {
        console.log(appConfig.apiConfig.countryGroups,"apiEndpoint",apiEndpoint)
        try {
            await load(appConfig.languageCode, dispatch, CountrySchema, Entity as Country, countryData, setCountriesStore);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching countryGroups data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.dailyMessages) {
        try {
            await load(languageCode, dispatch, DailyHomeMessagesSchema, Entity as DailyHomeMessagesEntity, dailyHomeNotificationdata, setDailyMessagesData, 'id');
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching dailyMessages data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.standardDeviation) {
        try {
            await load(languageCode, dispatch, StandardDevWeightForHeightSchema, Entity as StandardDevWeightForHeightEntity, standardDevData, setStandardDevWFHData);
            await load(languageCode, dispatch, StandardDevHeightForAgeSchema, Entity as StandardDevHeightForAgeEntity, standardDevData, setStandardDevHFAData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching standardDeviation data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.vaccinations) {
        try {
            await load(languageCode, dispatch, VaccinationSchema, Entity as VaccinationEntity, vaccineData, setAllVaccineData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching vaccinations data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.healthCheckupData) {
        try {
            await load(languageCode, dispatch, HealthCheckUpsSchema, Entity as HealthCheckUpsEntity, healthCheckupsData, setAllHealthCheckupsData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching healthCheckupData data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.childDevelopmentData) {
        try {
            await load(languageCode, dispatch, ChildDevelopmentSchema, Entity as ChildDevelopmentEntity, ChildDevelopmentData, setAllChildDevData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching childDevelopmentData data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.milestones) {
        try {
            await load(languageCode, dispatch, MilestonesSchema, Entity as MilestonesEntity, MileStonesData, setAllMileStonesData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching milestones data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.videoArticles) {
        try {
            await load(languageCode, dispatch, VideoArticleEntitySchema, Entity as VideoArticleEntity, VideoArticleData, setAllVideoArticlesData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching videoArticles data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.activities) {
        try {
            await load(languageCode, dispatch, ActivitiesEntitySchema, Entity as ActivitiesEntity, ActivitiesData, setAllActivitiesData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching activities data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.surveys) {
        try {
            await load(languageCode, dispatch, SurveysSchema, Entity as SurveysEntity, SurveyData, setAllSurveyData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching surveys data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.faqs) {
        try {
            await load(languageCode, dispatch, FAQsSchema, Entity as FAQsEntity, FaqsData, setAllFaqsData);
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching faqs data:', error);
        }

        return "success";
    }
    else if (apiEndpoint === appConfig.apiConfig.articles) {
        try {
            await load(languageCode, dispatch, ArticleEntitySchema, Entity as ArticleEntity, articledata, setAllArticleData, "");
        } catch (error) {
            if (requireStoredContent) throw error;
            console.error('Error fetching articles data:', error);
        }
        return "success";
    } else {
        return "success";
    }
}

export default getAllDataToStore;
