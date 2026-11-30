<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<section class="space-y-4">
	<h1 class="font-serif text-3xl font-semibold">Gospel reading for your e-reader</h1>
	<p class="text-stone-700">
		Pick Latter-day Saint books, magazines and articles, and Gospel Shelf formats them for e-ink and
		sends them to your Kindle or other e-reader. Scripture references pop up in place, and sources
		move to the back so they don't interrupt your reading.
	</p>

	{#if form?.sent}
		<p class="rounded border border-green-300 bg-green-50 p-3">
			Check <strong>{form.email}</strong> for a sign-in link.
		</p>
	{:else}
		<form method="POST" use:enhance class="flex flex-wrap gap-2">
			<input
				name="email"
				type="email"
				required
				placeholder="you@example.com"
				value={form?.email ?? ''}
				class="min-w-64 flex-1 rounded border border-stone-300 px-3 py-2"
			/>
			<button class="rounded bg-stone-900 px-4 py-2 text-white">Email me a sign-in link</button>
		</form>
		{#if form?.error}<p class="text-red-700">{form.error}</p>{/if}
	{/if}
</section>
