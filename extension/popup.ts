import type {
	CapturedPage,
	DeliveryRequest,
	DeliverySummary,
	Feed,
	LinkedMode,
	Me,
	PageOption,
	SubscriptionRequest
} from '../src/lib/api';
import { defaultServer, load, request, requestJson, save, type Settings } from './api';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const settingsForm = element<HTMLFormElement>('settings');
const main = element('main');
const message = element('message');
const optionsList = element<HTMLFieldSetElement>('options');
const deviceSelect = element<HTMLSelectElement>('device');
const linkedSelect = element<HTMLSelectElement>('linked');
const bundleSection = element('bundle');
const bundleList = element('bundle-list');
const recentSection = element('recent');
const recentList = element('recent-list');

const statusLabels: Record<DeliverySummary['status'], string> = {
	queued: 'Waiting',
	building: 'Building…',
	sent: 'Sent',
	ready: 'Download',
	failed: 'Failed'
};

let settings: Settings | null = null;
let tab: chrome.tabs.Tab | undefined;
let options: PageOption[] = [];
let bundle: CapturedPage[] = [];
let pollTimer: ReturnType<typeof setTimeout> | undefined;

function say(text: string, isError = false) {
	message.textContent = text;
	message.classList.toggle('error', isError);
}

function item(text: string, extra?: HTMLElement) {
	const li = document.createElement('li');
	const title = document.createElement('span');
	title.className = 'title';
	title.textContent = text;
	title.title = text;
	li.append(title);
	if (extra) li.append(extra);
	return li;
}

/** Runs a capture.js function in the open tab; null on pages extensions can't script. */
async function inTab<T>(func: () => T): Promise<T | null> {
	if (!tab?.id) return null;
	try {
		const target = { tabId: tab.id };
		await chrome.scripting.executeScript({ target, files: ['capture.js'] });
		const [result] = await chrome.scripting.executeScript({ target, func });
		return (result?.result as T | undefined) ?? null;
	} catch {
		return null;
	}
}

/** Reads the open tab with Readability; just the link when it has no article. */
async function capturedOrLink(): Promise<CapturedPage> {
	return (
		(await inTab(() => globalThis.shelfCapture?.() ?? null)) ?? {
			url: tab?.url ?? '',
			title: tab?.title
		}
	);
}

async function deliver(body: DeliveryRequest) {
	await request(settings!, '/api/deliveries', { method: 'POST', body: JSON.stringify(body) });
	await refreshRecent();
}

function selectedDevice() {
	return deviceSelect.value === 'download' ? null : Number(deviceSelect.value);
}

async function sendSelected() {
	const checked = optionsList.querySelector<HTMLInputElement>('input:checked');
	const option = options[Number(checked?.value ?? 0)];
	if (!option) return;
	const params: Record<string, string> = { ...option.params, linked: linkedSelect.value };
	if (option.wantsCapture) params.pages = JSON.stringify([await capturedOrLink()]);
	await deliver({ collectionId: option.collectionId, params, deviceId: selectedDevice() });
	say(`Building “${option.label}”. It can take a few minutes for big books.`);
}

function renderOptions() {
	optionsList.replaceChildren(
		...options.map((option, index) => {
			const label = document.createElement('label');
			const input = document.createElement('input');
			input.type = 'radio';
			input.name = 'option';
			input.value = String(index);
			input.checked = index === 0;
			label.append(input, option.label);
			return label;
		})
	);
	element<HTMLButtonElement>('send').disabled = !options.length;
	element<HTMLButtonElement>('add-to-bundle').disabled = !options.some((o) => o.wantsCapture);
	if (!options.length) say('Nothing to send from this page.');
}

function renderFeed(feed: Feed | undefined) {
	element('feed').hidden = !feed;
	if (!feed) return;
	element('feed-title').textContent = feed.title;
	busy(element('subscribe'), async () => {
		const body: SubscriptionRequest = { url: feed.url, deviceId: selectedDevice() };
		const added = await requestJson<{ title: string }>(settings!, '/api/subscriptions', {
			method: 'POST',
			body: JSON.stringify(body)
		});
		say(`Subscribed to ${added.title}. New posts arrive once a day.`);
	});
}

function renderBundle() {
	bundleSection.hidden = !bundle.length;
	bundleList.replaceChildren(
		...bundle.map((page, index) => {
			const remove = document.createElement('button');
			remove.className = 'link';
			remove.textContent = 'Remove';
			remove.onclick = () => {
				bundle.splice(index, 1);
				void save({ bundle }).then(renderBundle);
			};
			return item(page.title || page.url, remove);
		})
	);
}

async function download(delivery: DeliverySummary) {
	const response = await request(settings!, `/deliveries/${delivery.id}/download`);
	const fileName =
		response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ??
		`${delivery.id}.epub`;
	const url = URL.createObjectURL(await response.blob());
	await chrome.downloads.download({ url, filename: fileName });
}

async function refreshRecent() {
	clearTimeout(pollTimer);
	const deliveries = await requestJson<DeliverySummary[]>(settings!, '/api/deliveries');
	recentSection.hidden = !deliveries.length;
	recentList.replaceChildren(
		...deliveries.map((delivery) => {
			const status = document.createElement(delivery.status === 'ready' ? 'button' : 'span');
			status.className = delivery.status === 'ready' ? 'link status' : `status ${delivery.status}`;
			status.textContent = statusLabels[delivery.status];
			if (delivery.error) status.title = delivery.error;
			if (delivery.status === 'ready')
				status.onclick = () => void download(delivery).catch(showError);
			return item(delivery.title, status);
		})
	);
	if (deliveries.some((delivery) => ['queued', 'building'].includes(delivery.status)))
		pollTimer = setTimeout(() => void refreshRecent().catch(showError), 3000);
}

function showError(error: unknown) {
	say((error as Error).message, true);
}

function showSettings(show: boolean) {
	settingsForm.hidden = !show;
	main.hidden = show || !settings;
}

async function start() {
	const stored = await load();
	element<HTMLInputElement>('server').value = stored.server ?? defaultServer;
	element<HTMLInputElement>('token').value = stored.token ?? '';
	bundle = stored.bundle ?? [];
	settings = stored.server && stored.token ? { server: stored.server, token: stored.token } : null;
	if (!settings) {
		showSettings(true);
		say('Create a token on the Extension page of your Shelf server, then paste it here.');
		return;
	}
	showSettings(false);
	[tab] = await chrome.tabs.query({ active: true, currentWindow: true });
	element('page-title').textContent = tab?.title ?? '';
	renderBundle();

	const page = (await inTab(() => globalThis.shelfInspect?.() ?? null)) ?? {
		url: tab?.url ?? '',
		title: tab?.title
	};
	const [me, pageOptions] = await Promise.all([
		requestJson<Me>(settings, '/api/me'),
		requestJson<PageOption[]>(settings, '/api/options', {
			method: 'POST',
			body: JSON.stringify(page)
		})
	]);
	options = pageOptions;
	deviceSelect.replaceChildren(
		...me.devices.map((device) => new Option(device.name, String(device.id))),
		new Option('Download (EPUB)', 'download')
	);
	if (stored.deviceId && [...deviceSelect.options].some((o) => o.value === stored.deviceId))
		deviceSelect.value = stored.deviceId;
	linkedSelect.value = stored.linked ?? 'none';
	renderOptions();
	renderFeed(page.feeds?.[0]);
	await refreshRecent();
}

function busy(button: HTMLButtonElement, run: () => Promise<void>) {
	button.onclick = async () => {
		button.disabled = true;
		say('');
		try {
			await run();
		} catch (error) {
			showError(error);
		} finally {
			button.disabled = false;
		}
	};
}

settingsForm.onsubmit = async (event) => {
	event.preventDefault();
	const server = element<HTMLInputElement>('server').value.replace(/\/+$/, '');
	await save({ server, token: element<HTMLInputElement>('token').value.trim() });
	say('');
	await start().catch(showError);
};
element('toggle-settings').onclick = () => showSettings(settingsForm.hidden !== false);
element('create-token').onclick = () => {
	const server = element<HTMLInputElement>('server').value || defaultServer;
	void chrome.tabs.create({ url: new URL('/extension', server).href });
};
deviceSelect.onchange = () => void save({ deviceId: deviceSelect.value });
linkedSelect.onchange = () => void save({ linked: linkedSelect.value as LinkedMode });

busy(element('send'), sendSelected);
element('manage-kindle').onclick = () =>
	void chrome.tabs.create({
		url: 'https://www.amazon.com/hz/mycd/digital-console/contentlist/pdocs/dateDsc'
	});
busy(element('add-to-bundle'), async () => {
	const page = await capturedOrLink();
	bundle = [...bundle.filter((entry) => entry.url !== page.url), page];
	await save({ bundle });
	renderBundle();
	say(
		page.html
			? `Added. ${bundle.length} in the bundle.`
			: 'Added the link only: couldn’t read this page.'
	);
});
busy(element('send-bundle'), async () => {
	const title = element<HTMLInputElement>('bundle-title').value.trim();
	await deliver({
		collectionId: 'pages',
		params: {
			pages: JSON.stringify(bundle),
			linked: linkedSelect.value,
			...(title ? { title } : {})
		},
		deviceId: selectedDevice()
	});
	bundle = [];
	await save({ bundle });
	renderBundle();
	say('Building your bundle.');
});
element('clear-bundle').onclick = () => {
	bundle = [];
	void save({ bundle }).then(renderBundle);
};

void start().catch(showError);
