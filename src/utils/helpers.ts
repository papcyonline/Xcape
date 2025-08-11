export const helpers = {
    pick: (obj: any, keys: string[]) => {
        const result: any = {};
        keys.forEach(key => {
            if (key in obj) result[key] = obj[key];
        });
        return result;
    }
};