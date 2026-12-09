import {cliqueConfigs} from '../../../config/cliques';
import {type OptionsGroup} from '../../../containers/Dialog/df-dialog-utils';
import {selectCliqueCurrentAlias} from '../../selectors/cliques';
import {type CliqueFamily} from '../../../utils/strawberryControllerApi';
import {getCliqueApi} from '../../../utils/strawberryControllerApi';
import {cliqueDispatch} from './family';
import {type ThunkAction} from 'redux-thunk';

import CancelHelper, {isCancelled} from '../../../utils/cancel-helper';
import {wrapApiPromiseByToaster} from '../../../utils/utils';
import {type CliqueOptionsAction} from '../../reducers/cliques/options';
import {type RootState} from '../../reducers';
import {selectCluster} from '../../selectors/global';
import {selectIsAdmin} from '../../selectors/global/is-developer';

import {CLIQUE_OPTIONS} from '../../../constants/clique-page';
import {cliqueLoad} from './clique';
import {cliqueLoadCliqueSpeclet} from './speclet';

type OptionsThunkAction = ThunkAction<Promise<void>, RootState, unknown, CliqueOptionsAction>;

const cancelHelpers: Record<CliqueFamily, CancelHelper> = {
    chyt: new CancelHelper(),
    dq: new CancelHelper(),
};

export function cliqueLoadCliqueOptions(
    family: CliqueFamily,
    alias: string,
    showTooltipError?: boolean,
): OptionsThunkAction {
    return (dispatch, getState) => {
        const cancelHelper = cancelHelpers[family];
        const api = getCliqueApi(family);
        const dispatchFamily = cliqueDispatch<CliqueOptionsAction>(dispatch, family);
        const state = getState();
        const cluster = selectCluster(state);
        const isAdmin = selectIsAdmin(state);
        dispatchFamily({type: CLIQUE_OPTIONS.REQUEST, data: {dataAlias: alias}});

        const {prepareOptions} = cliqueConfigs[family];
        const requestOptions = {
            isAdmin,
            cancelToken: cancelHelper.removeAllAndGenerateNextToken(),
            skipErrorToast: true,
        };
        const options = api('describe_options', cluster, {alias}, requestOptions);
        const speclet = prepareOptions
            ? api('get_speclet', cluster, {alias}, requestOptions)
            : undefined;
        const result = Promise.all([options, speclet]).then(([description, rawSpeclet]) =>
            prepareOptions
                ? cancelHelper.wrap(prepareOptions(description.result, rawSpeclet?.result))
                : description.result,
        );
        return wrapApiPromiseByToaster(result, {
            toasterName: `${family}LoadCliqueOptions_` + alias,
            skipSuccessToast: true,
            skipErrorToast: !showTooltipError,
        })
            .then((data) => {
                dispatchFamily({
                    type: CLIQUE_OPTIONS.SUCCESS,
                    data: {data, dataAlias: alias},
                });
            })
            .catch((error) => {
                if (!isCancelled(error)) {
                    dispatchFamily({type: CLIQUE_OPTIONS.FAILURE, data: {error}});
                }
            });
    };
}

export function cliqueEditOptions(
    family: CliqueFamily,
    alias: string,
    changes: Record<string, unknown>,
    initialOptions: OptionsGroup[],
): OptionsThunkAction {
    return async (dispatch, getState) => {
        const api = getCliqueApi(family);
        const state = getState();
        const cluster = selectCluster(state);
        const isAdmin = selectIsAdmin(state);

        const {prepareOptionChanges} = cliqueConfigs[family];
        const options = prepareOptionChanges
            ? await prepareOptionChanges(changes, initialOptions)
            : changes;

        const options_to_remove: Array<string> = [];
        const options_to_set: typeof options = {};

        Object.keys(options).forEach((k) => {
            const key = k;
            if (options[key] === undefined) {
                options_to_remove.push(key);
            } else {
                options_to_set[key] = options[key];
            }
        });

        return api(
            'edit_options',
            cluster,
            {alias, options_to_set, options_to_remove},
            {isAdmin},
        ).then(() => {
            if (
                selectCluster(getState()) !== cluster ||
                selectCliqueCurrentAlias(getState(), family) !== alias
            ) {
                return;
            }
            dispatch(cliqueLoadCliqueOptions(family, alias));
            dispatch(cliqueLoad(family, alias));
            dispatch(cliqueLoadCliqueSpeclet(family, alias));
        });
    };
}
