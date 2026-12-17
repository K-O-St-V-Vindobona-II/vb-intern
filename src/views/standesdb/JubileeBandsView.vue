<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import standesdbService from '@/services/standesdbService'
import type { JubileeBandsResponse, JubileeBasisKind } from '@/types/standesdb'
import Card from 'primevue/card'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Tag from 'primevue/tag'

const BASIS_KIND_LABELS: Record<JubileeBasisKind, string> = {
  aufnahme: 'Aufnahme',
  burschung: 'Burschung',
}

const IMPRECISE_HINT = 'Das Datum ist nur jahrgenau bekannt, daher eine Spanne von Semestern.'

const loading = ref(true)
const loadFailed = ref(false)
const report = ref<JubileeBandsResponse | null>(null)

const memberLink = (id: string) => ({ name: 'standesdb-member-show', params: { id } })

const basisText = (kind: JubileeBasisKind, label: string) => `${BASIS_KIND_LABELS[kind]}: ${label}`

const upcomingRows = computed(() =>
  (report.value?.upcoming ?? []).map((entry) => ({
    key: `${entry.member.id}-${entry.semesters}`,
    memberId: entry.member.id,
    name: entry.member.cn,
    state: entry.member.state_label ?? '-',
    band: entry.band,
    semester: entry.semester_label,
    basis: basisText(entry.basis_kind, entry.basis_label),
    imprecise: entry.imprecise,
  })),
)

const overdueRows = computed(() =>
  (report.value?.overdue ?? []).map((entry) => ({
    key: entry.member.id,
    memberId: entry.member.id,
    name: entry.member.cn,
    state: entry.member.state_label ?? '-',
    missing: `${entry.semesters.join(', ')} Semester`,
    basis: basisText(entry.basis_kind, entry.basis_label),
    imprecise: entry.imprecise,
  })),
)

const undatedCount = computed(() => report.value?.undated_count ?? 0)

const undatedText = computed(() =>
  undatedCount.value === 1
    ? '1 Mitglied hat weder ein Aufnahme- noch ein Burschungsdatum und fehlt deshalb in der Liste.'
    : `${undatedCount.value} Mitglieder haben weder ein Aufnahme- noch ein Burschungsdatum und fehlen deshalb in der Liste.`,
)

const loadReport = async () => {
  loading.value = true
  loadFailed.value = false
  try {
    const resp = await standesdbService.getJubileeBands()
    report.value = resp.data
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(loadReport)
</script>

<template>
  <div class="jubilee-bands">
    <div class="jubilee-header">
      <h2>Standesdatenbank</h2>
      <p class="jubilee-subtitle">Jubelbänder der eigenen Verbindung</p>
    </div>

    <div v-if="loadFailed" class="load-error">
      <Message severity="error" :closable="false">
        Die Jubelbänder konnten nicht geladen werden.
      </Message>
      <Button label="Erneut versuchen" icon="pi pi-refresh" size="small" @click="loadReport" />
    </div>

    <template v-if="!loading && !loadFailed">
      <Card class="jubilee-section upcoming-section">
        <template #title>Fällig in den nächsten 12 Monaten</template>
        <template #content>
          <DataTable :value="upcomingRows" data-key="key" striped-rows size="small" scrollable>
            <template #empty>In den nächsten 12 Monaten wird kein Jubelband fällig.</template>
            <Column header="Semester">
              <template #body="{ data }">
                <span class="semester">{{ data.semester }}</span>
                <Tag
                  v-if="data.imprecise"
                  class="imprecise-tag"
                  value="ungenau"
                  severity="warn"
                  :title="IMPRECISE_HINT"
                />
              </template>
            </Column>
            <Column header="Name">
              <template #body="{ data }">
                <RouterLink class="member-link" :to="memberLink(data.memberId)">
                  {{ data.name }}
                </RouterLink>
              </template>
            </Column>
            <Column field="band" header="Jubelband" />
            <Column field="basis" header="Gezählt ab" />
            <Column field="state" header="Status" />
          </DataTable>
        </template>
      </Card>

      <Card class="jubilee-section overdue-section">
        <template #title>Überfällig (nicht unter Ehrungen eingetragen)</template>
        <template #subtitle>
          Nur Jubelbänder über dem höchsten bereits eingetragenen Jubelband.
        </template>
        <template #content>
          <DataTable :value="overdueRows" data-key="key" striped-rows size="small" scrollable>
            <template #empty>Keine überfälligen Jubelbänder.</template>
            <Column header="Name">
              <template #body="{ data }">
                <RouterLink class="member-link" :to="memberLink(data.memberId)">
                  {{ data.name }}
                </RouterLink>
              </template>
            </Column>
            <Column header="Fehlende Jubelbänder">
              <template #body="{ data }">
                <span>{{ data.missing }}</span>
                <Tag
                  v-if="data.imprecise"
                  class="imprecise-tag"
                  value="ungenau"
                  severity="warn"
                  :title="IMPRECISE_HINT"
                />
              </template>
            </Column>
            <Column field="basis" header="Gezählt ab" />
            <Column field="state" header="Status" />
          </DataTable>
        </template>
      </Card>

      <Message v-if="undatedCount > 0" class="undated-note" severity="info" :closable="false">
        {{ undatedText }}
      </Message>
    </template>
  </div>
</template>

<style scoped>
.jubilee-bands {
  max-width: 1000px;
  margin: 0 auto;
}

.jubilee-header {
  margin-bottom: 1rem;
}

.jubilee-subtitle {
  color: var(--p-text-muted-color);
  margin: 0;
}

.load-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.jubilee-section {
  margin-bottom: 1rem;
}

.semester {
  white-space: nowrap;
}

.imprecise-tag {
  margin-left: 0.5rem;
}

.member-link {
  color: var(--p-primary-color);
  cursor: pointer;
  text-decoration: none;
}

.member-link:hover {
  text-decoration: underline;
}

.undated-note {
  margin-bottom: 2rem;
}
</style>
