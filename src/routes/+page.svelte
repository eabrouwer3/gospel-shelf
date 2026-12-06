<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<section class="space-y-4">
	<h1 class="font-serif text-3xl font-semibold">Send what you're reading to your e-reader</h1>
	<p class="text-stone-700">
		Shelf turns an article, a bundle of pages, or a whole series, issue or book into a clean EPUB
		and sends it to your Kindle or other e-reader. Sources move to the back so they don't interrupt
		your reading, and linked pages come along so the links work without a browser.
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
