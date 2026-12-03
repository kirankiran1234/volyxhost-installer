@extends('layouts.admin')

@section('title')
    Administration
@endsection

@section('content-header')
    <h1>Administrative Overview<small>A quick glance at your system.</small></h1>
    <ol class="breadcrumb">
        <li><a href="{{ route('admin.index') }}">Admin</a></li>
        <li class="active">Index</li>
    </ol>
@endsection

@section('content')
<div class="row">
    <div class="col-xs-12">
        <div class="box
            @if($version->isLatestPanel())
                box-success
            @else
                box-danger
            @endif
        ">
            <div class="box-header with-border">
                <h3 class="box-title">System Information</h3>
            </div>
            <div class="box-body">
                @if ($version->isLatestPanel())
                    You are running Pterodactyl Panel version <code>{{ config('app.version') }}</code>. Your panel is up-to-date!
                @else
                    Your panel is <strong>not up-to-date!</strong> The latest version is <a href="https://github.com/Pterodactyl/Panel/releases/v{{ $version->getPanel() }}" target="_blank"><code>{{ $version->getPanel() }}</code></a> and you are currently running version <code>{{ config('app.version') }}</code>. You can find instructions on how to update your panel <a href="https://pterodactyl.io/panel/1.0/updating.html">here</a>.
                @endif
            </div>
        </div>
    </div>
</div>

<style>
    .vx-overview { margin-bottom: 18px; }
    .vx-kpi {
        position: relative;
        overflow: hidden;
        background: #141a22;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        padding: 16px 16px 14px 18px;
        margin-bottom: 14px;
        min-height: 118px;
    }
    .vx-kpi:before {
        content: "";
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 3px;
        background: #3dd68c;
    }
    .vx-kpi.is-warn:before { background: #f5b942; }
    .vx-kpi.is-hot:before { background: #f07178; }
    .vx-kpi-label {
        font-size: 11px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #8b97a8;
        font-weight: 600;
    }
    .vx-kpi-value {
        margin-top: 8px;
        font-size: 28px;
        line-height: 1.1;
        font-weight: 600;
        color: #f4f7fb;
        font-variant-numeric: tabular-nums;
    }
    .vx-kpi-meta {
        margin: 6px 0 12px;
        color: #8b97a8;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
    }
    .vx-meter {
        height: 6px;
        border-radius: 99px;
        background: #243041;
        overflow: hidden;
    }
    .vx-meter > span {
        display: block;
        height: 100%;
        border-radius: 99px;
        background: #3dd68c;
    }
    .vx-meter > span.is-warn { background: #f5b942; }
    .vx-meter > span.is-hot { background: #f07178; }
    .vx-section {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
        margin: 8px 2px 10px;
    }
    .vx-section h3 {
        margin: 0;
        font-size: 12px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        font-weight: 600;
        opacity: 0.72;
    }
    .vx-section span {
        font-size: 12px;
        opacity: 0.72;
        font-variant-numeric: tabular-nums;
    }
    .vx-node {
        display: block;
        color: inherit;
        text-decoration: none;
        background: #141a22;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        padding: 16px 18px 16px;
        margin-bottom: 12px;
    }
    .vx-node:hover,
    .vx-node:focus {
        color: inherit;
        text-decoration: none;
        border-color: rgba(255, 255, 255, 0.22);
    }
    .vx-node-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
    }
    .vx-node-name {
        font-size: 16px;
        font-weight: 600;
        color: #f4f7fb;
    }
    .vx-node-meta {
        margin-top: 3px;
        color: #8b97a8;
        font-size: 12px;
    }
    .vx-pills { white-space: nowrap; }
    .vx-pill {
        display: inline-block;
        margin-left: 6px;
        font-size: 11px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #c5d0dc;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 99px;
        padding: 3px 8px;
    }
    .vx-pill.is-maint {
        color: #f5b942;
        border-color: rgba(245, 185, 66, 0.45);
    }
    .vx-res { margin-top: 14px; }
    .vx-res-label {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 6px;
        font-size: 12px;
        color: #9aa6b5;
        font-variant-numeric: tabular-nums;
    }
    .vx-res-label b {
        color: #f4f7fb;
        font-weight: 600;
    }
    .vx-note {
        margin-top: 4px;
        color: #6f7d8e;
        font-size: 11px;
    }
    .vx-empty {
        background: #141a22;
        border: 1px dashed rgba(255, 255, 255, 0.14);
        border-radius: 10px;
        padding: 22px 18px;
        color: #8b97a8;
    }
    .vx-links { margin-top: 6px; }
    @media (max-width: 767px) {
        .vx-kpi-value { font-size: 24px; }
        .vx-pills { white-space: normal; margin-top: 8px; }
        .vx-pill { margin: 0 6px 0 0; }
    }
</style>

<div class="vx-overview">
    <div class="row">
        @php($ram = $overview['ram'])
        <div class="col-xs-12 col-sm-6 col-md-3">
            <div class="vx-kpi is-{{ $ram['online'] ? $ram['tone'] : 'ok' }}">
                <div class="vx-kpi-label">RAM in use</div>
                @if ($ram['online'])
                    <div class="vx-kpi-value">{{ $ram['used_label'] }}</div>
                    <div class="vx-kpi-meta">{{ $ram['percent_label'] }} of {{ $ram['max_label'] }} physical · {{ $overview['memory']['used_label'] }} assigned</div>
                    <div class="vx-meter"><span class="is-{{ $ram['tone'] }}" style="width: {{ $ram['bar'] }}%"></span></div>
                @else
                    <div class="vx-kpi-value">{{ $overview['memory']['used_label'] }}</div>
                    <div class="vx-kpi-meta">Assigned · no node reported live RAM</div>
                @endif
            </div>
        </div>
        <div class="col-xs-12 col-sm-6 col-md-3">
            <div class="vx-kpi is-{{ $ram['online'] ? $ram['tone'] : 'ok' }}">
                <div class="vx-kpi-label">RAM free</div>
                @if ($ram['online'])
                    <div class="vx-kpi-value">{{ $ram['left_label'] }}</div>
                    <div class="vx-kpi-meta">Free right now on {{ $ram['online'] }} of {{ $overview['node_count'] }} {{ \Illuminate\Support\Str::plural('node', $overview['node_count']) }}</div>
                    <div class="vx-meter"><span class="is-{{ $ram['tone'] }}" style="width: {{ $ram['left_bar'] }}%"></span></div>
                @else
                    <div class="vx-kpi-value">—</div>
                    <div class="vx-kpi-meta">No node reported live RAM</div>
                @endif
            </div>
        </div>
        @php($ld = $overview['live_disk'])
        <div class="col-xs-12 col-sm-6 col-md-3">
            <div class="vx-kpi is-{{ $ld['sized'] ? $ld['sized']['tone'] : 'ok' }}">
                <div class="vx-kpi-label">Disk in use</div>
                @if ($ld['online'])
                    <div class="vx-kpi-value">{{ $ld['used_label'] }}</div>
                    <div class="vx-kpi-meta">
                        @if ($ld['sized'])
                            {{ $ld['sized']['percent_label'] }} of {{ $ld['sized']['max_label'] }} on sized nodes · {{ $overview['disk']['used_label'] }} assigned
                        @else
                            Live on {{ $ld['online'] }} {{ \Illuminate\Support\Str::plural('node', $ld['online']) }} · {{ $overview['disk']['used_label'] }} assigned
                        @endif
                    </div>
                    @if ($ld['sized'])
                        <div class="vx-meter"><span class="is-{{ $ld['sized']['tone'] }}" style="width: {{ $ld['sized']['bar'] }}%"></span></div>
                    @endif
                @else
                    <div class="vx-kpi-value">{{ $overview['disk']['used_label'] }}</div>
                    <div class="vx-kpi-meta">Assigned · no node reported live disk</div>
                @endif
            </div>
        </div>
        <div class="col-xs-12 col-sm-6 col-md-3">
            <div class="vx-kpi is-{{ $ld['sized'] ? $ld['sized']['tone'] : 'ok' }}">
                <div class="vx-kpi-label">Disk free</div>
                @if ($ld['sized'])
                    <div class="vx-kpi-value">{{ $ld['sized']['left_label'] }}</div>
                    <div class="vx-kpi-meta">Free right now on {{ $ld['known'] }} of {{ $overview['node_count'] }} {{ \Illuminate\Support\Str::plural('node', $overview['node_count']) }}</div>
                    <div class="vx-meter"><span class="is-{{ $ld['sized']['tone'] }}" style="width: {{ $ld['sized']['left_bar'] }}%"></span></div>
                @else
                    <div class="vx-kpi-value">—</div>
                    <div class="vx-kpi-meta">Disk sizes not set for these nodes yet</div>
                @endif
            </div>
        </div>
    </div>

    <div class="vx-section">
        <h3>Nodes</h3>
        <span>{{ $overview['node_count'] }} {{ \Illuminate\Support\Str::plural('node', $overview['node_count']) }}</span>
    </div>

    @forelse ($overview['nodes'] as $node)
        <a class="vx-node" href="{{ $node['url'] }}">
            <div class="vx-node-top">
                <div>
                    <div class="vx-node-name">{{ $node['name'] }}</div>
                    <div class="vx-node-meta">
                        #{{ $node['id'] }}
                        · {{ $node['fqdn'] }}
                        @if ($node['location'])
                            · {{ $node['location'] }}
                        @endif
                    </div>
                </div>
                @if ($node['maintenance'])
                    <div class="vx-pills">
                        <span class="vx-pill is-maint">Maintenance</span>
                    </div>
                @endif
            </div>
            <div class="row">
                <div class="col-sm-6">
                    <div class="vx-res">
                        @if ($node['ram']['online'])
                            <div class="vx-res-label">
                                <span><b>RAM</b> {{ $node['ram']['used_label'] }} in use</span>
                                <span><b>{{ $node['ram']['left_label'] }}</b> free</span>
                            </div>
                            <div class="vx-meter"><span class="is-{{ $node['ram']['tone'] }}" style="width: {{ $node['ram']['bar'] }}%"></span></div>
                            <div class="vx-note">
                                {{ $node['ram']['percent_label'] }} of {{ $node['ram']['max_label'] }} physical
                                · {{ $node['assigned_label'] }} assigned to {{ $node['servers'] }} {{ \Illuminate\Support\Str::plural('server', $node['servers']) }}
                            </div>
                        @else
                            <div class="vx-res-label">
                                <span><b>RAM</b> {{ $node['memory']['used_label'] }} assigned</span>
                                <span>Offline</span>
                            </div>
                            <div class="vx-meter"><span style="width: 0%"></span></div>
                            <div class="vx-note">Wings did not answer, so live RAM is not available</div>
                        @endif
                    </div>
                </div>
                <div class="col-sm-6">
                    <div class="vx-res">
                        @php($nd = $node['live_disk'])
                        @if ($nd['online'] && $nd['known'])
                            <div class="vx-res-label">
                                <span><b>Disk</b> {{ $nd['used_label'] }} in use</span>
                                <span><b>{{ $nd['left_label'] }}</b> free</span>
                            </div>
                            <div class="vx-meter"><span class="is-{{ $nd['tone'] }}" style="width: {{ $nd['bar'] }}%"></span></div>
                            <div class="vx-note">{{ $nd['percent_label'] }} of {{ $nd['max_label'] }} · {{ $node['disk_assigned_label'] }} assigned</div>
                        @elseif ($nd['online'])
                            <div class="vx-res-label">
                                <span><b>Disk</b> {{ $nd['used_label'] }} in use</span>
                                <span>Size not set</span>
                            </div>
                            <div class="vx-meter"><span style="width: 0%"></span></div>
                            <div class="vx-note">{{ $node['disk_assigned_label'] }} assigned · add this node's disk size to see free space</div>
                        @else
                            <div class="vx-res-label">
                                <span><b>Disk</b> {{ $node['disk']['used_label'] }} assigned</span>
                                <span>Offline</span>
                            </div>
                            <div class="vx-meter"><span style="width: 0%"></span></div>
                            <div class="vx-note">Wings did not answer, so live disk is not available</div>
                        @endif
                    </div>
                </div>
            </div>
        </a>
    @empty
        <div class="vx-empty">No nodes yet. Add one under Nodes and capacity will show up here.</div>
    @endforelse
</div>

<div class="row vx-links">
    <div class="col-xs-6 col-sm-3 text-center">
        <a href="{{ $version->getDiscord() }}"><button class="btn btn-warning" style="width:100%;"><i class="fa fa-fw fa-support"></i> Get Help <small>(via Discord)</small></button></a>
    </div>
    <div class="col-xs-6 col-sm-3 text-center">
        <a href="https://pterodactyl.io"><button class="btn btn-primary" style="width:100%;"><i class="fa fa-fw fa-link"></i> Documentation</button></a>
    </div>
    <div class="clearfix visible-xs-block">&nbsp;</div>
    <div class="col-xs-6 col-sm-3 text-center">
        <a href="https://github.com/pterodactyl/panel"><button class="btn btn-primary" style="width:100%;"><i class="fa fa-fw fa-support"></i> GitHub</button></a>
    </div>
    <div class="col-xs-6 col-sm-3 text-center">
        <a href="{{ $version->getDonations() }}"><button class="btn btn-success" style="width:100%;"><i class="fa fa-fw fa-money"></i> Support the Project</button></a>
    </div>
</div>
@endsection
