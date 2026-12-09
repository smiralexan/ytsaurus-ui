import {useCallback, useEffect, useState} from 'react';
import CancelHelper from '../../../utils/cancel-helper';
import {useDispatch} from '../../../store/redux-hooks';
import {useClusterFromLocation} from '../../../hooks/use-cluster';
import {updateQueryDraft} from '../../../store/actions/query-tracker/query';
import {QueryEngine} from '../../../../shared/constants/engines';
import {YTApiId, ytApiV4Id} from '../../../rum/rum-wrap-api';
import {wrapApiPromiseByToaster} from '../../../utils/utils';

export function useDqSqlAction(openWidget: () => void) {
    const cluster = useClusterFromLocation();
    const dispatch = useDispatch();
    const [cancelHelper] = useState(() => new CancelHelper());
    useEffect(() => () => cancelHelper.removeAllRequests(), [cancelHelper, cluster]);
    return useCallback(
        (alias: string) => {
            wrapApiPromiseByToaster(
                ytApiV4Id.get<string>(YTApiId.dqQueryClusterName, {
                    setup: {proxy: cluster},
                    parameters: {path: '//sys/@cluster_name'},
                    cancellation: cancelHelper.removeAllAndSave,
                }),
                {toasterName: 'dqQueryCluster', skipSuccessToast: true},
            )
                .then(({value}) => {
                    dispatch(
                        updateQueryDraft({
                            engine: QueryEngine.YQL,
                            query: `PRAGMA DqEngine="force";\nPRAGMA dq.Clique=${JSON.stringify(`${value}.${alias}`)};\nSELECT 1;`,
                            settings: {cluster: value},
                        }),
                    );
                    openWidget();
                })
                .catch(() => undefined);
        },
        [dispatch, openWidget, cancelHelper, cluster],
    );
}
