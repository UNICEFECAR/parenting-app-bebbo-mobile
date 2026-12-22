import {diagnosticError} from '../../services/diagnostics';
import { appConfig } from '../../instances';
import { deleteDataRealm, openDataRealm } from '../config/dataDbConfig';
import { StandardDevHeightForAgeSchema } from '../schema/StandardDevHeightForAgeSchema';
import { StandardDevWeightForHeightSchema } from '../schema/StandardDevWeightForHeightSchema';
import { ConfigSettingsEntity, ConfigSettingsSchema } from './../schema/ConfigSettingsSchema';

// ONLY use for TypeScript types:
import type RealmInstance from 'realm';
import type {UpdateMode} from 'realm';
const deleteRealmFilesBeforeOpen = false;

class DataRealmCommon {
    public realm?: RealmInstance;
    private static instance: DataRealmCommon;

    public constructor() {
        // this.openRealm();
    }

    static getInstance(): DataRealmCommon {
        if (!DataRealmCommon.instance) {
            DataRealmCommon.instance = new DataRealmCommon();
        }
        return DataRealmCommon.instance;
    }

    public async openRealm(): Promise<RealmInstance | null | undefined> {
        if (this.realm) {
            return this.realm;
        }

        try {
            if (deleteRealmFilesBeforeOpen) {
                await deleteDataRealm();
            }

            // Open and cache
            this.realm = await openDataRealm();
            return this.realm;
        } catch (error) {
            console.log("openRealm error:", error);
            return null;
        }
    }
    public closeRealm(): any {
        if (this.realm) {
            this.realm.close();
            this.realm = undefined;
        }
    }

    public isRealmClosed(): boolean {
        let rval = true;

        if (this.realm) {
            rval = this.realm.isClosed;
        }

        return rval;
    }

    public async getObjectLength<Entity>(entitySchema: RealmInstance.ObjectSchema): Promise<number> {
        // return new Promise(async (resolve, reject) => {
            let result: any='';
            try {
                const realm = await this.openRealm();
                if (realm) {
                    const objLength = realm?.objects<Entity>(entitySchema.name).length;
                    result=objLength;
                    return result;
                }
                else {
                    result=0;
                    return result;
                }
            } catch  {
                result=0;
                return result;
            }
        // });
    }

    public async create<Entity>(entitySchema: RealmInstance.ObjectSchema, records: Entity[], _articleRelation?: string): Promise<any> {
        // Reject malformed collections before opening or changing the cache.
        if (!Array.isArray(records)) return "fail";
        // return new Promise(async (resolve, reject) => {
            let result: any='';
            try {
                const realm = await this.openRealm();
                if (realm) {
                    realm.write(() => {
                        if (records?.length > 0) {
                            records.forEach(record => {
                                realm?.create<Entity>(entitySchema.name, record, "modified" as UpdateMode);
                            })
                        }
                        result="success";
                        return result
                    });
                    return result;
                }
                else {
                    result="fail";
                    return result
                }
            } catch (e) {
                console.error("data insert err", diagnosticError(e instanceof Error ? e : "Cache operation failed"));
                result="fail";
                return result
            }
        // });
    }
    private articleRecord(record: any, existing: any, articleRelation: string): any {
        const pinned = existing?.isarticle_pinned == appConfig.isArticlePinned || articleRelation == appConfig.isArticlePinned;
        // Refresh content even when the existing record is becoming pinned.
        return {
            ...record,
            // Drupal sends false for empty formatted bodies and can return checkbox flags
            // as booleans as well as numeric strings. Realm requires an integer flag.
            ...(record.body === false ? {body: ''} : {}),
            ...(record.do_not_feature == null
                ? {do_not_feature: existing?.do_not_feature ?? 0}
                : (typeof record.do_not_feature === 'boolean' || ['0', '1'].includes(String(record.do_not_feature)))
                    ? {do_not_feature: Number(record.do_not_feature)} : {}),
            meta_keywords: record.meta_keywords ?? existing?.meta_keywords ?? '',
            isarticle_pinned: pinned ? appConfig.isArticlePinned : articleRelation,
        };
    }

    /** All replacement tables change in one synchronous Realm transaction.
     * A failed record or process interruption leaves the previous catalogue intact.
     */
    public async replaceContent(batches: {schema: RealmInstance.ObjectSchema; records: any; articleRelation: string}[]): Promise<'success' | 'fail'> {
        try {
            const realm = await this.openRealm();
            if (!realm) return 'fail';
            const writes: {name: string; records: any[]}[] = [];
            for (const batch of batches) {
                if (batch.schema.name === StandardDevWeightForHeightSchema.name) {
                    const {weight_for_height, height_for_age} = batch.records ?? {};
                    if (!Array.isArray(weight_for_height) || !Array.isArray(height_for_age)) throw new Error('Invalid chart reference content');
                    writes.push({name: StandardDevWeightForHeightSchema.name, records: weight_for_height},
                        {name: StandardDevHeightForAgeSchema.name, records: height_for_age});
                } else {
                    if (!batch.schema.name || !Array.isArray(batch.records)) throw new Error('Invalid replacement content');
                    const records = batch.schema.name === 'ArticleEntity'
                        ? batch.records.map(record => this.articleRecord(record, realm.objectForPrimaryKey(batch.schema.name, record.id), batch.articleRelation))
                        : batch.records;
                    writes.push({name: batch.schema.name, records});
                }
            }
            realm.write(() => {
                for (const name of new Set(writes.map(write => write.name))) realm.delete(realm.objects(name));
                for (const write of writes) for (const record of write.records) realm.create(write.name, record, 'modified' as UpdateMode);
            });
            return 'success';
        } catch (error) {
            console.error('Content replacement failed', diagnosticError(error instanceof Error ? error : 'Cache operation failed'));
            return 'fail';
        }
    }

    public async createArticles<Entity extends {id: number; isarticle_pinned?: string; body?: string | boolean; do_not_feature?: string | number | boolean; meta_keywords?: string}>(
        entitySchema: RealmInstance.ObjectSchema, records: Entity[], articleRelation: string
    ): Promise<'success' | 'fail'> {
        try {
            const realm = await this.openRealm();
            if (!realm || !Array.isArray(records)) return 'fail';
            realm.write(() => {
                for (const record of records) {
                    const existing = realm.objectForPrimaryKey<{id: number; isarticle_pinned?: string; body?: string | boolean; do_not_feature?: string | number; meta_keywords?: string}>(entitySchema.name, record.id);
                    realm.create<Entity>(entitySchema.name, this.articleRecord(record, existing, articleRelation), 'modified' as UpdateMode);
                }
            });
            return 'success';
        } catch (error) {
            console.error('Article cache write failed', diagnosticError(error instanceof Error ? error : 'Cache operation failed'));
            return 'fail';
        }
    }
    public async createStandardDev<Entity>(records: {weight_for_height?: Entity[]; height_for_age?: Entity[]}): Promise<any> {
        // return new Promise(async (resolve, reject) => {
            let result: any='';
            try {
                const realm = await this.openRealm();
                if (realm) {
                    realm.write(() => {
                        const weightforheight = records.weight_for_height ?? [];
                        const heightforAge = records.height_for_age ?? [];
                        if (weightforheight?.length > 0) {
                            realm.delete(realm.objects(StandardDevWeightForHeightSchema.name));
                            weightforheight.forEach((record: any) => {
                                realm?.create<Entity>(StandardDevWeightForHeightSchema.name, record, "modified" as UpdateMode);
                            })
                        }
                        if (heightforAge?.length > 0) {
                            realm.delete(realm.objects(StandardDevHeightForAgeSchema.name));
                            heightforAge.forEach((record: any) => {
                                realm?.create<Entity>(StandardDevHeightForAgeSchema.name, record, "modified" as UpdateMode);
                            })
                        }
                        result="success";
                        return result;
                    });
                    return result;
                }
                else {
                    result="fail";
                        return result;
                }
            } catch (e) {
                console.error("data insert err", diagnosticError(e instanceof Error ? e : "Cache operation failed"));
                result="fail";
                return result;
            }
        // });
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Retain the existing generic caller API for settings updates.
    public async updateSettings<Entity>(_entitySchema: RealmInstance.ObjectSchema, key: string, value: string): Promise<string> {
        let result: any='';
        // return new Promise(async (resolve, reject) => {
            try {
                const realm = await this.openRealm();
                if (realm) {
                    const allVariables = realm.objects<ConfigSettingsEntity>(ConfigSettingsSchema.name);
                    const variablesWithKey = allVariables.filtered(`key == "${key}"`);
                    const keyAlreadyExists = variablesWithKey && variablesWithKey.length > 0 ? true : false;
                    if (keyAlreadyExists) {
                        realm?.write(() => {
                            console.log("write")
                            variablesWithKey[0].value = value;
                            variablesWithKey[0].updatedAt = new Date();
                            
                        });
                        result="success";
                        return result
                    }
                    else {
                        realm?.write(() => {
                            console.log("write")
                            realm?.create<ConfigSettingsEntity>(ConfigSettingsSchema.name, {
                                key: key,
                                value: value,
                                createdAt: new Date(),
                                updatedAt: new Date(),
                            }, "modified" as UpdateMode);
                            result="success";
                            return result
                        });
                    }
                    result="success";
                    return result
                }
                else {
                    result="fail";
                    return result
                }
            } catch (e) {
                console.error("data insert err", diagnosticError(e instanceof Error ? e : "Cache operation failed"));
                result="fail";
                return result
            }
        // });
    }
    public async getData<Entity>(entitySchema: RealmInstance.ObjectSchema, sortedOrder?: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
            let result: any='';
            try {
                const realm = await this.openRealm();
                if (realm) {
                    if (sortedOrder != null && sortedOrder != "" && sortedOrder != undefined) {
                        const obj = realm?.objects<Entity>(entitySchema.name).sorted(sortedOrder);
                        result=obj
                        return result;
                    }
                    else {
                        const obj = realm?.objects<Entity>(entitySchema.name);
                        result=obj
                        return result;
                    }
                }
                else {
                    result=[]
                    return result;
                }
            } catch  {
                result=[]
                return result;
            }
        // });
    }
    public async getFilteredData<Entity>(entitySchema: RealmInstance.ObjectSchema, filterData: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
            let result: any='';
            // console.log('Error is here on getFiltered data',filterData)
            try {
                // console.log('Error is here on getFiltered data success');
                const realm = await this.openRealm();
                if (realm) {
                    const obj = realm?.objects<Entity>(entitySchema.name).filtered(filterData);
                    result=obj
                    return result;
                }
                else {
                    result=[]
                    return result;
                }
            } catch  {
                result=[]
            
                return result;

            }
        // });
    }

    public async deleteDeltaData(Schemavideo: string, Schemaarticle: string, Schemaactivities: string, Schemafaqs: string, records: any): Promise<any> {
        try {
            const realm = await this.openRealm();
            if (!realm || !records || typeof records !== 'object') return 'error';
            const groups = [
                [Schemaarticle, records.article ?? []],
                [Schemaactivities, records.activities ?? []],
                [Schemavideo, records.video_article ?? []],
                [Schemafaqs, records.faq ?? []],
            ] as const;
            realm.write(() => {
                for (const [schema, ids] of groups) {
                    if (!Array.isArray(ids)) throw new Error('Invalid archive ID list');
                    for (const value of ids) {
                        // Archive IDs may be numbers or numeric strings; Realm primary keys are integers.
                        const id = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
                        if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 0) {
                            throw new Error('Invalid archive content ID');
                        }
                        const record = realm.objectForPrimaryKey(schema, id);
                        if (record) realm.delete(record);
                    }
                }
            });
            return 'success';
        } catch (error) {
            console.error('Archive cache cleanup failed', diagnosticError(error instanceof Error ? error : 'Cache operation failed'));
            return 'error';
        }
    }
    public async delete(Schema: string, filterCondition: any): Promise<any> {
        let result: any='';
        // return new Promise(async (resolve, reject) => {
            try {
                const realm = await this.openRealm();
                if (realm) {
                    realm?.write(() => {
                        console.log("write")
                        if (
                            realm.objects(Schema).filtered(filterCondition)
                                .length > 0
                        ) {
                            realm.delete(
                                realm.objects(Schema).filtered(filterCondition)
                            );
                        }
                        result='success'
                        return result;
                    });
                }
                else {
                    result='error'
                    return result;
                }
            } catch  {
                result='error'
                return result;
            }
        // });
    }
    public async deleteAllAtOnce(): Promise<any> {
        // return new Promise(async (resolve, reject) => {
            let result: any='';
            try {
                const realm = await this.openRealm();
                if (realm) {
                    realm?.write(() => {
                        console.log("write")
                        // This method is used only by country/language content resets.
                        // Caregiver settings and unsent events are not content cache.
                        for (const schema of realm.schema) {
                            if (!schema.embedded && ![ConfigSettingsSchema.name, 'Event'].includes(schema.name)) {
                                realm.delete(realm.objects(schema.name));
                            }
                        }
                      
                    });
                    result='success';
                    console.log(result,"..newresult1")
                    return result;
                }
                else {
                    result='fail';
                    return result;
                }
            } catch  {
                result='error';
                return result;
            }
        // });

    }
    public async deleteOneByOne(entitySchema: RealmInstance.ObjectSchema): Promise<any> {
        // return new Promise(async (resolve, reject) => {
            let result: any='';
            try {
                const realm = await this.openRealm();
                if (realm) {
                    const allRecords = realm?.objects(entitySchema.name);

                    realm?.write(() => {
                        console.log("write")
                        realm?.delete(allRecords);
                     
                    });
                    result='success'
                    return result;
                }
                else {
                    result='fail'
                    return result;
                }
            } catch  {
                result='fail'
                return result;
            }
        // });
    }
}
export const dataRealmCommon = DataRealmCommon.getInstance();
