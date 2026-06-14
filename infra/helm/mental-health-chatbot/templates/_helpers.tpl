{{- define "mental-health-chatbot.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "mental-health-chatbot.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else if contains (include "mental-health-chatbot.name" .) .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name (include "mental-health-chatbot.name" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "mental-health-chatbot.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" -}}
{{- end -}}

{{- define "mental-health-chatbot.labels" -}}
helm.sh/chart: {{ include "mental-health-chatbot.chart" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{ include "mental-health-chatbot.selectorLabels" . }}
{{- end -}}

{{- define "mental-health-chatbot.selectorLabels" -}}
app.kubernetes.io/name: {{ include "mental-health-chatbot.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "mental-health-chatbot.backendName" -}}
{{- printf "%s-backend" (include "mental-health-chatbot.fullname" .) -}}
{{- end -}}

{{- define "mental-health-chatbot.frontendName" -}}
{{- printf "%s-frontend" (include "mental-health-chatbot.fullname" .) -}}
{{- end -}}

{{- define "mental-health-chatbot.backendFullname" -}}
{{- printf "%s-%s" (include "mental-health-chatbot.fullname" .root) .backendName | trunc 63 | trimSuffix "-" -}}
{{- end -}}
