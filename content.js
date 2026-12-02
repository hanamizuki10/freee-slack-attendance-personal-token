
// Slackユーザートークン・チャンネルIDの初期値
let SLACK_USER_TOKEN = '';
let SLACK_CHANNEL_ID = '';

// カスタムメッセージの初期値
let CUSTOM_MESSAGES = {
    clockIn: '',
    clockOut: '',
    breakStart: '',
    breakEnd: ''
};

// chrome.storage.localから設定を取得
chrome.storage.local.get([
    'slackUserToken',
    'slackChannelId',
    'messageClockIn',
    'messageClockOut',
    'messageBreakStart',
    'messageBreakEnd'
], function(result) {
    SLACK_USER_TOKEN = result.slackUserToken || '';
    SLACK_CHANNEL_ID = result.slackChannelId || '';
    CUSTOM_MESSAGES.clockIn = result.messageClockIn || '';
    CUSTOM_MESSAGES.clockOut = result.messageClockOut || '';
    CUSTOM_MESSAGES.breakStart = result.messageBreakStart || '';
    CUSTOM_MESSAGES.breakEnd = result.messageBreakEnd || '';
});

// 設定変更を監視
chrome.storage.onChanged.addListener(function(changes, namespace) {
    if (namespace === 'local') {
        if (changes.slackUserToken) {
            SLACK_USER_TOKEN = changes.slackUserToken.newValue || '';
        }
        if (changes.slackChannelId) {
            SLACK_CHANNEL_ID = changes.slackChannelId.newValue || '';
        }
        if (changes.messageClockIn) {
            CUSTOM_MESSAGES.clockIn = changes.messageClockIn.newValue || '';
        }
        if (changes.messageClockOut) {
            CUSTOM_MESSAGES.clockOut = changes.messageClockOut.newValue || '';
        }
        if (changes.messageBreakStart) {
            CUSTOM_MESSAGES.breakStart = changes.messageBreakStart.newValue || '';
        }
        if (changes.messageBreakEnd) {
            CUSTOM_MESSAGES.breakEnd = changes.messageBreakEnd.newValue || '';
        }
    }
});

// 打刻ボタンのラベルと、対応するカスタムメッセージのキー・既定メッセージ
const ATTENDANCE_BUTTONS = {
    '出勤': { messageKey: 'clockIn', defaultMessage: '勤務開始します' },
    '退勤': { messageKey: 'clockOut', defaultMessage: '退勤します' },
    '休憩開始': { messageKey: 'breakStart', defaultMessage: '休憩します' },
    '休憩終了': { messageKey: 'breakEnd', defaultMessage: '再開します' }
};

// クリックされた要素が打刻ボタン（またはその内側）であれば、そのラベルを返す
// NOTE: freee側のクラス名はビルドのたびに変わりうる（例: _vb-button_1xut9_3）ため、
//       クラス名には依存せず、ボタンの表示テキストとdata-testidで判定する
function findAttendanceLabel(target) {
    if (!(target instanceof Element)) return null;

    const button = target.closest('button, [role="button"]');
    if (!button) return null;

    // 無効化されているボタンは打刻されないので通知しない
    if (button.disabled || button.getAttribute('aria-disabled') === 'true') return null;

    const candidates = [button.textContent, button.getAttribute('data-testid')];
    for (const candidate of candidates) {
        const label = (candidate || '').trim();
        if (Object.hasOwn(ATTENDANCE_BUTTONS, label)) {
            return label;
        }
    }
    return null;
}

// 打刻ボタンのクリックをdocumentで一括して監視する
// NOTE: ボタンごとにリスナーを付ける方式だと、freeeが画面を再描画してボタンを
//       差し替えるたびに付け直しが必要になるため、イベント委譲にしている。
//       キャプチャフェーズで受けるので、freee側が伝播を止めても検知できる。
//       イベントの伝播は停止しない（元のボタンアクションもそのまま実行される）。
document.addEventListener('click', function(event) {
    const label = findAttendanceLabel(event.target);
    if (!label) return;

    // console.log(`ボタンがクリックされました: ${label}`);

    const { messageKey, defaultMessage } = ATTENDANCE_BUTTONS[label];

    // 非同期で処理して元のボタンアクションをブロックしない
    setTimeout(() => {
        sendSlackMessage(CUSTOM_MESSAGES[messageKey] || defaultMessage);
    }, 0);
}, true);

// Slackにメッセージを送信（background.js経由でCORS回避）
async function sendSlackMessage(message) {
    if (!SLACK_USER_TOKEN || !SLACK_CHANNEL_ID) {
        alert('SlackユーザートークンまたはチャンネルIDが設定されていません。設定画面で入力してください。');
        return;
    }
    try {
        chrome.runtime.sendMessage({
            type: 'sendSlackMessage',
            slackUserToken: SLACK_USER_TOKEN,
            slackChannelId: SLACK_CHANNEL_ID,
            message: message
        }, function(response) {
            if (response && response.success) {
                // 成功時は特に何もしない（必要ならここで通知）
            } else {
                let errorMsg = (response && response.error) ? response.error : 'Slack APIエラー';
                alert(`Slackメッセージ送信失敗: ${errorMsg}`);
                console.error('Slackメッセージ送信失敗:', errorMsg, response);
            }
        });
    } catch (error) {
        alert(`Slackメッセージ送信中にエラー: ${error.message}`);
        console.error('Slackメッセージ送信中にエラー:', error);
    }
}
