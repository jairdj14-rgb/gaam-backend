import { AsyncLocalStorage } from 'async_hooks';

interface Store {
  user?: any;
}

export const asyncLocalStorage = new AsyncLocalStorage<Store>();

export const RequestContext = {
  getUser: () => asyncLocalStorage.getStore()?.user,

  setUser: (user: any) => {
    const store = asyncLocalStorage.getStore();
    if (store) {
      store.user = user;
    }
  },
};
