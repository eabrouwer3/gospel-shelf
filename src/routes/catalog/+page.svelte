<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { linkedModes } from '#lib/api.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const inProgress = $derived(
		data.deliveries.some((item) => item.status === 'queued' || item.status === 'building')
	);
	$effect(() => {
		if (!inProgress) return;
		const timer = setInterval(() => void invalidateAll(), 5000);
		return () => clearInterval(timer);
	});

	const statusLabels = {
		queued: 'Waiting',
		building: 'Building…',
		sent: 'Sent',
		ready: 'Ready',
		failed: 'Failed'
	};
</script>

<h1 class="mb-2 font-serif text-2xl font-semibold">Catalog</h1>
{#if !data.devices.length}
	<p class="mb-6 rounded border border-amber-300 bg-amber-50 p-3">
		<a href={resolve('/devices')} class="underline">Add your e-reader</a> to have books emailed to it.
		You can still download them.
	</p>
{/if}
{#if form?.requested}
	<p class="mb-6 rounded border border-green-300 bg-green-50 p-3">
		Building <strong>{form.requested}</strong>. Large books can take a few minutes.
	</p>
{/if}
{#if form?.error}<p class="mb-6 text-red-700">{form.error}</p>{/if}

<ul class="mb-10 space-y-4">
	{#each data.collections as collection (collection.id)}
		<li class="rounded border border-stone-200 bg-white p-4">
			<form method="POST" use:enhance class="space-y-3">
				<input type="hidden" name="collectionId" value={collection.id} />
				<div class="flex items-baseline gap-2">
					<h2 class="font-semibold">{collection.title}</h2>
					{#if collection.permission !== 'open'}
						<span class="rounded bg-stone-100 px-2 text-xs text-stone-600">
							Preview: awaiting publisher permission
						</span>
					{/if}
				</div>
				{#each collection.params as param (param.name)}
					<label class="block">
						<span class="text-sm text-stone-600">{param.description}</span>
						{#if param.name === 'linked'}
							<select name="linked" class="mt-1 block rounded border border-stone-300 px-3 py-2">
								{#each linkedModes as mode (mode)}<option>{mode}</option>{/each}
							</select>
						{:else}
							<input
								name={param.name}
								required={param.required}
								class="mt-1 w-full rounded border border-stone-300 px-3 py-2"
							/>
						{/if}
					</label>
				{/each}
				<div class="flex flex-wrap gap-2">
					<select name="deviceId" class="rounded border border-stone-300 px-3 py-2">
						{#each data.devices as reader (reader.id)}
							<option value={reader.id}>Send to {reader.name}</option>
						{/each}
						<option value="download">Prepare a download</option>
					</select>
					<button class="rounded bg-stone-900 px-4 py-2 text-white">Go</button>
				</div>
			</form>
		</li>
	{/each}
</ul>

{#if data.deliveries.length}
	<h2 class="mb-3 font-semibold">Recent</h2>
	<ul class="divide-y divide-stone-200 rounded border border-stone-200 bg-white">
		{#each data.deliveries as item (item.id)}
			<li class="flex flex-wrap items-center gap-3 p-3 text-sm">
				<span class="flex-1">{item.title ?? item.collectionId}</span>
				<span class="text-stone-500">{item.createdAt.toLocaleString()}</span>
				{#if item.status === 'ready'}
					<a href={resolve('/deliveries/[id]/download', { id: String(item.id) })} class="underline">
						Download
					</a>
				{:else}
					<span
						class={item.status === 'failed' ? 'text-red-700' : 'text-stone-700'}
						title={item.error ?? ''}
					>
						{statusLabels[item.status]}
					</span>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
