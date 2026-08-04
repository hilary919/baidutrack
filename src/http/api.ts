import request from './request'

export default {
    getSiteList: (config?: any) => {
        return request({
            url: 'getSiteList',
            method: 'post',
            ...config
        });
    },
    getData: (data: any) => {
        return request({
            url: 'getData',
            method: 'post',
            data
        });
    }
}