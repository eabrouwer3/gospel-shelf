<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<h1 class="mb-6 font-serif text-2xl font-semibold">Your e-readers</h1>

{#if data.devices.length}
	<ul class="mb-8 divide-y divide-stone-200 rounded border border-stone-200 bg-white">
		{#each data.devices as reader (reader.id)}
			<li class="flex flex-wrap items-center gap-3 p-3">
				<div class="flex-1">
					<div class="font-medium">{reader.name}</div>
					<div class="text-sm text-stone-600">{reader.address}</div>
					{#if reader.testSentAt}
						<div class="text-xs text-stone-500">
							Test sent {reader.testSentAt.toLocaleString()}
						</div>
					{/if}
				</div>
				<form method="POST" action="?/test" use:enhance>
					<input type="hidden" name="id" value={reader.id} />
					<button class="rounded border border-stone-300 px-3 py-1 text-sm">
						Send test document
					</button>
				</form>
				<form method="POST" action="?/remove" use:enhance>
					<input type="hidden" name="id" value={reader.id} />
					<button class="text-sm text-red-700">Remove</button>
				</form>
			</li>
		{/each}
	</ul>
{/if}
{#if form?.testSent}
	<p class="mb-6 rounded border border-green-300 bg-green-50 p-3">
		Test document sent. It should show up on your e-reader in a minute or two.
	</p>
{/if}
{#if form?.error}<p class="mb-6 text-red-700">{form.error}</p>{/if}

<form
	method="POST"
	action="?/add"
	use:enhance
	class="mb-10 space-y-3 rounded border border-stone-200 bg-white p-4"
>
	<h2 class="font-semibold">Add an e-reader</h2>
	<label class="block">
		<span class="text-sm text-stone-600">Name</span>
		<input
			name="name"
			placeholder="My Kindle"
			class="mt-1 w-full rounded border border-stone-300 px-3 py-2"
		/>
	</label>
	<label class="block">
		<span class="text-sm text-stone-600">Send-to-device email address</span>
		<input
			name="address"
			type="email"
			required
			placeholder="yourname_abc123@kindle.com"
			value={form?.address ?? ''}
			class="mt-1 w-full rounded border border-stone-300 px-3 py-2"
		/>
	</label>
	<button class="rounded bg-stone-900 px-4 py-2 text-white">Add</button>
</form>

<section class="space-y-3 text-stone-700">
	<h2 class="font-semibold text-stone-900">Kindle setup (one time)</h2>
	<ol class="list-decimal space-y-2 pl-5">
		<li>
			Open
			<a
				class="underline"
				href="https://www.amazon.com/hz/mycd/preferences/myx#/home/settings/payment"
				target="_blank"
				rel="noreferrer"
			>
				Manage Your Content and Devices → Preferences → Personal Document Settings
			</a>.
		</li>
		<li>
			Copy your device's <strong>Send-to-Kindle email address</strong> (ends in
			<code>@kindle.com</code>) and add it above.
		</li>
		<li>
			Under <strong>Approved Personal Document E-mail List</strong>, add
			<code class="rounded bg-stone-100 px-1">{data.senderAddress}</code>. Amazon ignores email from
			senders that aren't on this list.
		</li>
		<li>Click <strong>Send test document</strong>. Look for it under Library → All → Docs.</li>
	</ol>
	<p class="text-sm">
		PocketBook works the same way with your <code>@pbsync.com</code> address: add the sender above to
		its whitelist.
	</p>
</section>
