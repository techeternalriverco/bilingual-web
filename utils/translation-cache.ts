export interface TranslationCache {
  getMany(keys: string[]): Promise<(string | undefined)[]>;
  setMany(entries: [key: string, translation: string][]): Promise<void>;
}

export async function translationCacheKey(
  text: string,
  model: string,
  targetLanguage: string,
  kind: 'page' | 'subtitle' = 'page',
): Promise<string> {
  const parts = [text, model, targetLanguage];
  if (kind === 'subtitle') parts.push(kind);
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const DATABASE_NAME = 'bilingual-web';
const STORE_NAME = 'translations';

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export function createIndexedDbTranslationCache(
  options: { indexedDB?: IDBFactory } = {},
): TranslationCache {
  let database: Promise<IDBDatabase> | undefined;

  function open(): Promise<IDBDatabase> {
    database ??= (() => {
      const request = (options.indexedDB ?? indexedDB).open(DATABASE_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
      return requestResult(request).then(
        (db) => {
          db.onclose = () => (database = undefined);
          db.onversionchange = () => {
            db.close();
            database = undefined;
          };
          return db;
        },
        (error: unknown) => {
          database = undefined;
          throw error;
        },
      );
    })();
    return database;
  }

  return {
    async getMany(keys) {
      const store = (await open()).transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME);
      return Promise.all(
        keys.map((key) => requestResult(store.get(key) as IDBRequest<string | undefined>)),
      );
    },
    async setMany(entries) {
      const transaction = (await open()).transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      for (const [key, translation] of entries) store.put(translation, key);
      await transactionDone(transaction);
    },
  };
}
