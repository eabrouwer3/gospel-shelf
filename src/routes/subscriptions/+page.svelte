<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<h1 class="mb-2 font-serif text-2xl font-semibold">Feeds</h1>
<p class="mb-6 text-stone-700">
	New posts from each feed arrive once a day as one book. Posts already in the feed when you
	subscribe aren't sent.
</p>

{#if form?.added}
	<p class="mb-6 rounded border border-green-300 bg-green-50 p-3">
		Subscribed to <strong>{form.added}</strong>.
	</p>
{/if}
{#if form?.error}<p class="mb-6 text-red-700">{form.error}</p>{/if}

<form
	method="POST"
	action="?/add"
	use:enhance
	class="mb-8 space-y-3 rounded border border-stone-200 bg-white p-4"
>
	<label class="block">
		<span class="text-sm text-stone-600">Feed URL, or a page that links to its feed</span>
		<input
			name="url"
			type="url"
			required
			placeholder="https://example.org/feed"
			class="mt-1 w-full rounded border border-stone-300 px-3 py-2"
		/>
	</label>
	<div class="flex flex-wrap gap-2">
		<select name="deviceId" class="rounded border border-stone-300 px-3 py-2">
			{#each data.devices as reader (reader.id)}
				<option value={reader.id}>Send to {reader.name}</option>
			{/each}
			<option value="download">Keep for download</option>
		</select>
		<button class="rounded bg-stone-900 px-4 py-2 text-white">Subscribe</button>
	</div>
</form>

{#if data.subscriptions.length}
	<ul class="divide-y divide-stone-200 rounded border border-stone-200 bg-white">
		{#each data.subscriptions as feed (feed.id)}
			<li class="flex flex-wrap items-center gap-3 p-3 text-sm">
				<div class="flex-1">
					<div class="font-medium">{feed.title}</div>
					<div class="text-stone-500">{feed.feedUrl}</div>
				</div>
				<span class="text-stone-600">{feed.deviceName ?? 'Download'}</span>
				<form method="POST" action="?/remove" use:enhance>
					<input type="hidden" name="id" value={feed.id} />
					<button class="text-red-700">Unsubscribe</button>
				</form>
			</li>
		{/each}
	</ul>
{/if}
